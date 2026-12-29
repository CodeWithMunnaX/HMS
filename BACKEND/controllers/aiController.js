const { canAccessPatient, notFound } = require('../middlewares/access');
const { uploadToCloudinary } = require('../config/cloudinary');
const MedicalFile = require('../models/MedicalFile');
const Patient = require('../models/Patient');
const { geminiConfigured, generateText } = require('../lib/gemini');

// Scans may only be fetched from our own Cloudinary storage or the fixed sample-image
// hosts the app uses, never from any address a caller sends (that would let anyone
// make the server call internal addresses)
const SCAN_HOSTS = ['res.cloudinary.com', 'upload.wikimedia.org', 'images.unsplash.com'];
const isAllowedScanUrl = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && SCAN_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
};

/**
 * @desc    Analyze a Medical Scan (X-Ray, CT, MRI, Ultrasound) with Gemini Multimodal Vision AI
 * @route   POST /api/ai/analyze-scan
 * @access  Private / Public
 */
const analyzeMedicalScan = async (req, res) => {
  try {
    if (req.body?.patientId && !(await canAccessPatient(req.user, req.body.patientId))) {
      return notFound(res, 'Patient');
    }

    let imageBase64 = null;
    let mimeType = 'image/jpeg';
    let fileUrl = null;

    // 1. Extract image from multer file upload OR body payload
    if (req.file) {
      imageBase64 = req.file.buffer.toString('base64');
      mimeType = req.file.mimetype || 'image/jpeg';
      
      // Upload to Cloudinary for permanent storage reference
      try {
        const uploadRes = await uploadToCloudinary(req.file.buffer, 'hms_ai_scans', 'image');
        fileUrl = uploadRes.url;
      } catch (uploadErr) {
        console.warn('[AI Scan Cloudinary Upload Warning]:', uploadErr.message);
      }
    } else if (req.body.imageBase64) {
      // Direct base64 string
      const raw = req.body.imageBase64;
      if (raw.includes('base64,')) {
        const parts = raw.split('base64,');
        mimeType = raw.split(';')[0].replace('data:', '') || 'image/jpeg';
        imageBase64 = parts[1];
      } else {
        imageBase64 = raw;
      }
      fileUrl = req.body.fileUrl || null;
    } else if (req.body.fileUrl) {
      if (!isAllowedScanUrl(req.body.fileUrl)) {
        return res.status(400).json({ success: false, message: 'Please upload the scan image again' });
      }
      fileUrl = req.body.fileUrl;
      // Fetch image from URL to convert to base64
      try {
        const imgRes = await fetch(fileUrl, {
          redirect: 'error',
          signal: AbortSignal.timeout(15000),
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
          },
        });
        const arrayBuf = await imgRes.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        imageBase64 = buf.toString('base64');
        mimeType = imgRes.headers.get('content-type') || 'image/jpeg';
      } catch (fetchErr) {
        console.error('Failed to download image from fileUrl:', fetchErr);
      }
    }

    if (!imageBase64) {
      return res.status(400).json({
        success: false,
        message: 'No scan image provided. Please upload an image file or provide a valid base64/URL.',
      });
    }

    const scanCategory = req.body.scanCategory || 'General Radiology (X-Ray / CT / MRI)';
    const clinicalNotes = req.body.clinicalNotes || req.body.symptoms || 'Patient undergoing routine clinical assessment';
    const patientId = req.body.patientId || null;

    // Fetch patient info if available for clinical context
    let patientDetails = null;
    if (patientId) {
      patientDetails = await Patient.findById(patientId);
    }

    let aiReport = null;

    if (geminiConfigured()) {
      const prompt = `You are CarePulse AI Senior Clinical Radiologist and Multimodal Diagnostic Assistant.
You are evaluating a diagnostic medical scan (${scanCategory}).
Clinical Patient Context: "${clinicalNotes}". ${patientDetails ? `Patient: ${patientDetails.name}, Age: ${patientDetails.age}, Gender: ${patientDetails.gender}, Blood: ${patientDetails.bloodGroup}` : ''}

Analyze this medical image with rigorous clinical precision and respond in STRICT, VALID JSON format with NO markdown wrapping, matching this exact schema:

{
  "modality": "Modality name and anatomical projection (e.g. Posterior-Anterior (PA) Chest Radiograph)",
  "imageQuality": "Adequate / Optimal / Sub-optimal with brief note on positioning & exposure",
  "severity": "Normal" | "Mild" | "Moderate" | "Critical - Immediate Attention",
  "primaryImpression": "Primary diagnostic conclusion in 1-2 clear clinical sentences",
  "differentialDiagnoses": ["Diagnosis 1", "Diagnosis 2", "Diagnosis 3"],
  "keyFindings": [
    "Key observation point 1 with anatomical landmark",
    "Key observation point 2 (e.g. lung fields, bone alignment, soft tissues, vascularity)",
    "Key observation point 3"
  ],
  "abnormalitiesDetected": [
    "Specific pathology or abnormality name if any"
  ],
  "recommendedActions": [
    "Next clinical step (e.g. Sputum culture, CT with IV Contrast, Orthopedic splinting, Antibiotic regimen)",
    "Follow-up imaging timeframe or specialist referral"
  ],
  "criticalAlert": false,
  "confidenceScore": "e.g. 94%",
  "disclaimer": "AI-Assisted Diagnostic Assessment for clinical decision support. Must be verified by a licensed medical practitioner."
}`;

      const rawText = await generateText({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }, { inlineData: { mimeType: mimeType.split(';')[0], data: imageBase64 } }],
          },
        ],
        maxOutputTokens: 2048,
        timeoutMs: 60000,
      });
      if (rawText) {
        try {
          aiReport = JSON.parse(rawText.replace(/```json/gi, '').replace(/```/g, '').trim());
        } catch {
          aiReport = null;
        }
      }
    }

    // Never show a made-up report: without a real AI reading, say so plainly.
    if (!aiReport) {
      return res.status(503).json({
        success: false,
        message: 'The AI scan reader is not available right now. Please ask a radiologist (scan doctor) to read this scan.',
      });
    }

    // If patientId is provided, optionally attach to patient's MedicalFile collection
    if (patientId && fileUrl) {
      try {
        await MedicalFile.create({
          patient: patientId,
          title: `AI Scan Analysis: ${scanCategory}`,
          category: 'X-Ray / Scan',
          fileUrl: fileUrl,
          fileType: 'image/jpeg',
          notes: `[AI Diagnostic Summary]: ${aiReport.primaryImpression}`,
        });
      } catch (saveErr) {
        console.warn('[Could not auto-save MedicalFile]:', saveErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: 'AI Multimodal Medical Scan analysis completed successfully.',
      data: {
        fileUrl: fileUrl,
        scanCategory: scanCategory,
        analyzedAt: new Date().toISOString(),
        report: aiReport,
      },
    });
  } catch (error) {
    console.error('[AI Scan Analyzer Controller Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to process AI Medical Scan analysis',
    });
  }
};

module.exports = {
  analyzeMedicalScan,
};
