import React from 'react';
import { Avatar } from './Avatar';
import { useAuth } from '../../context/AuthContext';
import {
  LayoutDashboard,
  CalendarCheck,
  Users,
  Stethoscope,
  FileText,
  BedDouble,
  Receipt,
  FolderLock,
  LogOut,
  Activity,
  HeartPulse,
  Clock,
  FileCheck,
  Shield,
  CreditCard,
  User,
  PlusCircle,
} from 'lucide-react';

export const Sidebar = ({ activeTab, setActiveTab }) => {
  const { user, logout, isPatient, isDoctor } = useAuth();

  // Role-specific navigation definitions
  const doctorNav = [
    { id: 'overview', label: "Today's Patients", icon: LayoutDashboard },
    { id: 'prescriptions', label: 'Write Medicines', icon: FileCheck },
    { id: 'patients', label: 'My Patients', icon: Users },
    { id: 'scans', label: 'Scans & Reports', icon: FolderLock },
  ];

  const patientNav = [
    { id: 'overview', label: 'Home', icon: HeartPulse },
    { id: 'appointments', label: 'My Visits', icon: CalendarCheck },
    { id: 'prescriptions', label: 'My Medicines', icon: FileCheck },
    { id: 'reports', label: 'My Reports', icon: FolderLock },
    { id: 'billing', label: 'My Bills', icon: Receipt },
    { id: 'profile', label: 'My Details', icon: User },
  ];

  const adminNav = [
    { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
    { id: 'appointments', label: 'Appointments', icon: CalendarCheck },
    { id: 'patients', label: 'Patients', icon: Users },
    { id: 'doctors', label: 'Doctors', icon: Stethoscope },
    { id: 'wards', label: 'Beds', icon: BedDouble },
    { id: 'prescriptions', label: 'Medicines', icon: FileCheck },
    { id: 'billing', label: 'Bills & Payments', icon: Receipt },
    { id: 'vault', label: 'Reports & Files', icon: FolderLock },
  ];

  let currentNav = adminNav;
  let portalTitle = 'Admin Suite';
  let portalIcon = Activity;
  let badgeText = 'Hospital Ops';

  if (isDoctor) {
    currentNav = doctorNav;
    portalTitle = 'Doctor Portal';
    portalIcon = Stethoscope;
    badgeText = 'Clinical Desk';
  } else if (isPatient) {
    currentNav = patientNav;
    portalTitle = 'Patient Hub';
    portalIcon = HeartPulse;
    badgeText = 'Personal Health';
  }

  const PortalIconComponent = portalIcon;

  return (
    <aside className="app-sidebar">
      <div className="sidebar-brand">
        <div className="brand-icon-wrapper">
          <PortalIconComponent size={22} />
        </div>
        <div className="brand-text">
          <span className="brand-title">CarePulse</span>
          <span className="brand-badge">{badgeText}</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        <div className="nav-section-title">{portalTitle}</div>
        {currentNav.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <Icon className="nav-item-icon" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="user-profile-widget">
          <Avatar src={user?.avatar} name={user?.name} size={44} shape="circle" className="user-avatar" />
          <div className="user-info">
            <div className="user-name">{user?.name || 'Guest User'}</div>
            <div className="user-role-tag">{user?.role || 'Visitor'} • {user?.department || 'Care'}</div>
          </div>
          <button
            onClick={logout}
            title="Sign Out"
            style={{ color: '#94a3b8', padding: '0.4rem', cursor: 'pointer' }}
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
};
