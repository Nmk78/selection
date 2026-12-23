// The big screen's looks. The admin picks one; every screen follows.
// The colours of each are in stage.module.css, under the same id.
export type Theme = { id: string; name: string; hint: string };

export const THEMES: Theme[] = [
  { id: "classic", name: "Classic blue", hint: "For a dark room" },
  { id: "white", name: "Black on white", hint: "Weak projector or bright room" },
  { id: "bands", name: "White with blue bands", hint: "Now and Next clearly apart" },
  { id: "yellow", name: "Black on yellow", hint: "When white looks dull or glares" },
  { id: "black", name: "White on black", hint: "Lights off, strong projector" },
];

export const themeOf = (id?: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];
