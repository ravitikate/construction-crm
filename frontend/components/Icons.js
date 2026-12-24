'use client';

const I = ({ children, size = 20, style }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={style}>{children}</svg>
);

export const IcHome = () => <I><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9 21v-6h6v6" /></I>;
export const IcFolder = () => <I><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" /></I>;
export const IcUsers = () => <I><circle cx="9" cy="8" r="3.2" /><path d="M3.5 20c.5-3.5 2.8-5 5.5-5s5 1.5 5.5 5" /><circle cx="17" cy="9" r="2.4" /><path d="M16 15.2c2.3.1 4 1.5 4.5 4.3" /></I>;
export const IcBudget = () => <I><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18" /><path d="M7 15h4" /></I>;
export const IcOrder = () => <I><path d="M7 3h10a2 2 0 0 1 2 2v16l-3-2-2 2-2-2-2 2-2-2-3 2V5a2 2 0 0 1 2-2z" /><path d="M9 8h6M9 12h6" /></I>;
export const IcBill = () => <I><path d="M6 2h9l4 4v16H6z" /><path d="M14 2v5h5" /><path d="M9 12h7M9 16h7M9 8h3" /></I>;
export const IcShield = () => <I><path d="M12 3l8 3v6c0 4.5-3 8-8 9-5-1-8-4.5-8-9V6l8-3z" /><path d="m9 12 2 2 4-4" /></I>;
export const IcBell = () => <I><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6z" /><path d="M10 20a2 2 0 0 0 4 0" /></I>;
export const IcFlow = () => <I><circle cx="5" cy="12" r="2.2" /><circle cx="19" cy="5" r="2.2" /><circle cx="19" cy="19" r="2.2" /><path d="M7 11l10-5M7 13l10 5" /></I>;
export const IcBuilding = () => <I><rect x="4" y="3" width="16" height="18" rx="1.5" /><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3" /></I>;
export const IcPlus = () => <I size={15}><path d="M12 5v14M5 12h14" /></I>;
export const IcX = () => <I size={14}><path d="M6 6l12 12M18 6 6 18" /></I>;
export const IcChat = ({ size = 16, style }) => <I size={size} style={style}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.5A8 8 0 1 1 21 12z" /></I>;
export const IcCheck = () => <I size={14}><path d="m4 12 5 5L20 6" /></I>;
export const IcTruck = () => <I><path d="M3 6h11v10H3z" /><path d="M14 9h4l3 3v4h-7" /><circle cx="7" cy="18" r="1.8" /><circle cx="17" cy="18" r="1.8" /></I>;
export const IcDoc = () => <I><path d="M7 3h8l4 4v14H7z" /><path d="M15 3v4h4" /><path d="M10 12h6M10 16h6" /></I>;
export const IcChevron = ({ style }) => <I size={13} style={style}><path d="m9 6 6 6-6 6" /></I>;
export const IcArrowUp = () => <I size={15}><path d="M12 19V5M5 12l7-7 7 7" /></I>;
export const IcArrowDown = () => <I size={15}><path d="M12 5v14M5 12l7 7 7-7" /></I>;
export const IcMenu = () => <I size={20}><path d="M4 6h16M4 12h16M4 18h16" /></I>;
export const IcSettings = () => <I><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.7 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c.14.6.65 1.03 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51.97z" /></I>;
export const IcPin = () => <I><path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 12 2.5a7 7 0 0 1 7 7C19 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></I>;
export const IcRuler = () => <I><path d="M3 16.5 16.5 3 21 7.5 7.5 21z" /><path d="m7 13 1.5 1.5M10 10l1.5 1.5M13 7l1.5 1.5" /></I>;
export const IcTree = () => <I><rect x="3" y="3" width="8" height="5" rx="1.2" /><rect x="13" y="9.5" width="8" height="5" rx="1.2" /><rect x="13" y="16.5" width="8" height="5" rx="1.2" /><path d="M7 8v11h6M7 12h6" /></I>;
export const IcPercent = () => <I><path d="M19 5 5 19" /><circle cx="7.5" cy="7.5" r="2.5" /><circle cx="16.5" cy="16.5" r="2.5" /></I>;
export const IcGavel = () => <I><path d="m14 13-7.5 7.5a2.1 2.1 0 0 1-3-3L11 10" /><path d="m16 16 6-6" /><path d="m8 8 6-6" /><path d="m9 7 8 8" /><path d="m21 11-8-8" /></I>;
export const IcCalendar = () => <I><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></I>;
export const IcUser = () => <I><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></I>;
export const IcUpload = () => <I size={16}><path d="M12 16V4M6 9l6-5 6 5" /><path d="M4 20h16" /></I>;
export const IcGrid = () => <I><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></I>;
export const IcCart = () => <I><circle cx="9" cy="20" r="1.6" /><circle cx="17" cy="20" r="1.6" /><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.6L21 8H6" /></I>;
export const IcActivity = () => <I><path d="M3 12h4l3-8 4 16 3-8h4" /></I>;
export const IcBellRing = () => <I><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6z" /><path d="M10 20a2 2 0 0 0 4 0" /><path d="M2 9a8 8 0 0 1 2-5M22 9a8 8 0 0 0-2-5" /></I>;
export const IcDownload = () => <I size={15}><path d="M12 4v12M6 11l6 5 6-5" /><path d="M4 20h16" /></I>;
export const IcEye = () => <I size={15}><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></I>;
export const IcAlert = () => <I size={15}><path d="M12 3 2 21h20z" /><path d="M12 10v5M12 18h.01" /></I>;
export const IcChart = () => <I><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></I>;
export const IcHold = () => <I size={15}><rect x="6" y="11" width="12" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></I>;
export const IcHourglass = ({ size = 16, style }) => <I size={size} style={style}><path d="M6 2h12M6 22h12" /><path d="M7 2c0 5 3.5 6.5 5 8 1.5-1.5 5-3 5-8" /><path d="M7 22c0-5 3.5-6.5 5-8 1.5 1.5 5 3 5 8" /></I>;
export const IcCheckCircle = ({ size = 16, style }) => <I size={size} style={style}><circle cx="12" cy="12" r="9.5" fill="currentColor" stroke="none" /><path d="m7.5 12.2 3 3 6-6.4" stroke="#fff" strokeWidth="2.2" /></I>;
export const IcXCircle = ({ size = 16, style }) => <I size={size} style={style}><circle cx="12" cy="12" r="9.5" fill="currentColor" stroke="none" /><path d="m8.4 8.4 7.2 7.2M15.6 8.4l-7.2 7.2" stroke="#fff" strokeWidth="2.2" /></I>;
export const IcDots = ({ size = 18, style }) => <I size={size} style={style}><circle cx="12" cy="5.5" r="1.4" fill="currentColor" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /><circle cx="12" cy="18.5" r="1.4" fill="currentColor" /></I>;
export const IcPrint = ({ size = 16, style }) => <I size={size} style={style}><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="9" rx="2" /><path d="M6 15h12v6H6z" /></I>;
export const IcSend = ({ size = 16, style }) => <I size={size} style={style}><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4z" /></I>;
export const IcMail = ({ size = 16, style }) => <I size={size} style={style}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></I>;
export const IcEdit = ({ size = 15, style }) => <I size={size} style={style}><path d="m14 5 5 5M4 20l4.2-.8L20 7.4 16.6 4 4.8 15.8 4 20z" /></I>;
export const IcTrash = ({ size = 15, style }) => <I size={size} style={style}><path d="M4 7h16M10 11v6M14 11v6M5 7l1 14h12l1-14M9 7V4h6v3" /></I>;
export const IcEyeOff = ({ size = 15, style }) => <I size={size} style={style}><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6 0 10 7 10 7a14.6 14.6 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s4 7 10 7a10.7 10.7 0 0 0 4.1-.8" /></I>;
export const IcUndo = ({ size = 15, style }) => <I size={size} style={style}><path d="M9 14 4 9l5-5" /><path d="M4 9h9a7 7 0 0 1 0 14h-2" /></I>;
export const IcRefresh = ({ size = 15, style }) => <I size={size} style={style}><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3" /></I>;
export const IcLogout = ({ size = 15, style }) => <I size={size} style={style}><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></I>;

export const VisionerOneMark = ({ size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44" aria-hidden="true">
    <path d="M3 39h38" stroke="#132b45" strokeWidth="2.5" />
    <path d="M5 19h10v20H5z" fill="#f47a20" />
    <path d="M16 7h12v32H16z" fill="#14283e" />
    <path d="M29 15h10v24H29z" fill="#18a878" />
    <g fill="#fff"><path d="M8 23h2v3H8zM11 23h2v3h-2zM8 29h2v3H8zM11 29h2v3h-2z" /><path d="M19 12h2v3h-2zM23 12h2v3h-2zM19 19h2v3h-2zM23 19h2v3h-2zM19 26h2v3h-2zM23 26h2v3h-2zM19 33h2v3h-2zM23 33h2v3h-2z" /><path d="M32 19h2v3h-2zM35 19h2v3h-2zM32 26h2v3h-2zM35 26h2v3h-2zM32 33h2v3h-2zM35 33h2v3h-2z" /></g>
  </svg>
);
