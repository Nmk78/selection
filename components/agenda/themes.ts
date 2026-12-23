// The big screen's looks. The admin picks one; every screen follows.
// The colours of each are in stage.module.css, under the same id.
// `xl`: the Now / Next board without its top bar, with everything a fifth larger
export type Theme = { id: string; name: string; hint: string; xl?: boolean };

export const THEMES: Theme[] = [
  { id: "classic", name: "Classic blue", hint: "For a dark room" },
  { id: "blue", name: "Solid blue", hint: "Classic blue for a bright room" },
  { id: "white", name: "Black on white", hint: "Weak projector or bright room" },
  { id: "white-xl", name: "Black on white, extra large", hint: "Very bright room, poor projector", xl: true },
  { id: "split", name: "White and black halves", hint: "Next stands out from Now" },
  { id: "bands", name: "White with blue bands", hint: "Now and Next clearly apart" },
  { id: "yellow", name: "Black on yellow", hint: "When white looks dull or glares" },
  { id: "black", name: "White on black", hint: "Lights off, strong projector" },
  { id: "black-xl", name: "White on black, extra large", hint: "Lights off, seen from far away", xl: true },
];

export const themeOf = (id?: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];
