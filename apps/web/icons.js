const icons = {
  game:'<path d="M8 5h8q3 0 4 4l2 8q0 4-3 3l-4-4H9l-4 4q-3 1-3-3l2-8q1-4 4-4Z"/><path d="M6 10.5h4M8 8.5v4M15 11.5h.1M18 9.5h.1"/>',
  bank:'<path d="m2 8 10-6 10 6v1H2zM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20"/>',
  history:'<path d="M3 4v6h6M3.5 10a9 9 0 1 1 2 8M12 7v5l3 2"/>',
  settings:'<path d="m10 2-.6 2.4-2.2 1.3-2.5-.5-2 3.5 1.7 1.8v3L2.7 15.3l2 3.5 2.5-.5 2.2 1.3L10 22h4l.6-2.4 2.2-1.3 2.5.5 2-3.5-1.7-1.8v-3l1.7-1.8-2-3.5-2.5.5-2.2-1.3L14 2Z"/><circle cx="12" cy="12" r="3.5"/>',
  heart:'<path d="M12 21 3.6 12.2C-2 5.8 6 0 12 6.4 18 0 26 5.8 20.4 12.2Z"/>',
  play:'<path fill="currentColor" d="M6 4 20 12 6 20Z"/>',
  next:'<path d="m9 5 7 7-7 7"/>',
  back:'<path d="M21 12H3m8-8-8 8 8 8"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>',
  plus:'<path d="M4 12h16M12 4v16"/>',
  sound:'<path d="M3 9v6h4l5 4V5L7 9ZM16 8q4 4 0 8M19 5q7 7 0 14"/>',
  mute:'<path d="M3 9v6h4l5 4V5L7 9ZM16 9l6 6m0-6-6 6"/>',
  medal:'<circle cx="12" cy="12" r="9"/><path d="M12 8v8"/>',
  inbox:'<path d="M4 5h16l2 10v5H2v-5zM2 15h6l1.5 2h5l1.5-2H22"/>'
}
export function icon(key,size=20) {
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+icons[key]+'</svg>'
}
