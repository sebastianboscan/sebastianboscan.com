// Step plan for the glasses version of the gingerbread house app.
// The phone app at /gingerbread-house/app (public/gingerbread-house/app/index.html)
// carries the full instructions; keep step names and minutes in sync with it.

export type Mode = "kit" | "graham";

export type GlassStep = {
  readonly title: string;
  readonly minutes: number;
  readonly lines: readonly string[];
};

export const GOAL_MINUTES = 30;

export const PLANS: Readonly<Record<Mode, { readonly label: string; readonly steps: readonly GlassStep[] }>> = {
  kit: {
    label: "STORE KIT",
    steps: [
      { title: "Set out the pieces", minutes: 2, lines: ["Lay every piece flat.", "Find front, back, 2 sides, 2 roof pieces."] },
      { title: "Get the icing ready", minutes: 2, lines: ["Knead the pouch 1 minute.", "Snip ⅛ inch off the tip."] },
      { title: "First corner", minutes: 4, lines: ["Ice the base and stand the front wall.", "Press a side wall to it. Hold 1 minute."] },
      { title: "Close the box", minutes: 4, lines: ["Add back and second side wall.", "Ice every touching edge. Prop with cans."] },
      { title: "Let the walls set", minutes: 5, lines: ["Hands off. Sort your candy.", "Wall top still moves? Wait 1 to 2 more min."] },
      { title: "Put the roof on", minutes: 4, lines: ["Ice the wall tops. Set one roof piece.", "Add the second, ice the peak, hold 1 min."] },
      { title: "Let the roof set", minutes: 3, lines: ["Hands off.", "Plan where the candy goes."] },
      { title: "Decorate", minutes: 3, lines: ["Dot of icing, then press the candy on.", "Keep the cans in place. Press gently."] },
      { title: "Snow and finish", minutes: 1, lines: ["Pipe icicles on the roof edges.", "Let it harden 1 hour before moving."] },
    ],
  },
  graham: {
    label: "GRAHAM CRACKERS",
    steps: [
      { title: "Set up the base", minutes: 2, lines: ["Cover the board in foil.", "5 whole sheets. Snap 1 in half."] },
      { title: "Stir the icing", minutes: 2, lines: ["1 cup powdered sugar + 1 tbsp milk.", "Thick like toothpaste. Into a bag."] },
      { title: "Melt the glue", minutes: 3, lines: ["1 cup candy melts, 50% power 1 min.", "Then 30 s bursts, stirring. Bag it."] },
      { title: "Raise the walls", minutes: 5, lines: ["Whole sheets for sides, squares for ends.", "Glue each edge. Hold 30 seconds."] },
      { title: "Let the walls set", minutes: 4, lines: ["Glue the inside corners.", "Hands off. Fridge if it fits."] },
      { title: "Put the roof on", minutes: 4, lines: ["Glue a side wall top, lay a sheet on.", "Meet in a peak. Hold 1 minute."] },
      { title: "Let the roof set", minutes: 3, lines: ["Hands off. Fridge if it fits.", "Snip the icing bag."] },
      { title: "Decorate", minutes: 3, lines: ["Dot of icing, then press the candy on.", "Cover the open ends with icing."] },
      { title: "Snow and finish", minutes: 2, lines: ["Pipe icicles on the roof edges.", "Let it harden 1 hour before moving."] },
    ],
  },
};
