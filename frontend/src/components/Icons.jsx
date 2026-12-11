// Inline SVG icons (stroke style), so there's no icon-font dependency.
const base = {
  width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
}
const make = (...paths) => {
  const Icon = ({ size, ...props }) => (
    <svg {...base} width={size || base.width} height={size || base.height} {...props}>
      {paths.map((d, i) => (typeof d === 'string' ? <path key={i} d={d} /> : <d.tag key={i} {...d.attrs} />))}
    </svg>
  )
  return Icon
}
const circle = (cx, cy, r) => ({ tag: 'circle', attrs: { cx, cy, r } })
const rect = (x, y, width, height, rx) => ({ tag: 'rect', attrs: { x, y, width, height, rx } })

export const ChatIcon = make('M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z')
export const PhoneIcon = make('M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.1 9.9a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z')
export const VideoIcon = make('M23 7l-7 5 7 5V7z', rect(1, 5, 15, 14, 2))
export const VideoOffIcon = make('M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.66 0H14a2 2 0 0 1 2 2v3.34l1 1L23 7v10', 'M1 1l22 22')
export const MicIcon = make('M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z', 'M19 10v2a7 7 0 0 1-14 0v-2', 'M12 19v4', 'M8 23h8')
export const MicOffIcon = make('M1 1l22 22', 'M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6', 'M17 16.95A7 7 0 0 1 5 12v-2m14 0v2c0 .4-.03.78-.1 1.16', 'M12 19v4', 'M8 23h8')
export const HangupIcon = make('M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.4 19.4 0 0 1-3.33-2.67m-2.67-3.34A19.8 19.8 0 0 1 2.1 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.1 9.9', 'M23 1L1 23')
export const UserIcon = make('M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', circle(12, 7, 4))
export const LogoutIcon = make('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9')
export const SendIcon = make('M22 2L11 13', 'M22 2l-7 20-4-9-9-4 20-7z')
export const SearchIcon = make(circle(11, 11, 8), 'M21 21l-4.35-4.35')
export const BackIcon = make('M15 18l-6-6 6-6')
export const CheckIcon = make('M20 6L9 17l-5-5')
export const CheckAllIcon = make('M18 6L7 17l-5-5', 'M22 10l-7.5 7.5L13 16')
export const ClockIcon = make(circle(12, 12, 10), 'M12 6v6l4 2')
export const AlertIcon = make(circle(12, 12, 10), 'M12 8v4', 'M12 16h.01')
export const IncomingIcon = make('M17 7L7 17', 'M17 17H7V7')
export const OutgoingIcon = make('M7 17L17 7', 'M7 7h10v10')
export const PinIcon = make('M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z', circle(12, 10, 3))
export const CameraIcon = make('M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z', circle(12, 13, 4))
export const XIcon = make('M18 6L6 18', 'M6 6l12 12')
export const SmileIcon = make(circle(12, 12, 10), 'M8 14s1.5 2 4 2 4-2 4-2', 'M9 9h.01', 'M15 9h.01')
