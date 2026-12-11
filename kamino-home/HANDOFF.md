# Kamino site: design changes to apply

**Status:** 10 Dec 2026.

This file lists design changes made in a prototype of the Kamino site. Apply them to the production site. The prototype was built from the production site's compiled HTML and CSS, so the class names here (`l-pkhead`, `l-hubsec`, `l-iycomm`…) should match the production source. Where a change needs code, the files are in the `handoff/` folder next to this file.

**Live prototype:** https://tmpostudio.github.io/experiments/kamino-home/
**Its code:** https://github.com/tmpostudio/experiments/tree/main/kamino-home (`index.html`, `css/home-tweaks.css` for every style change, `js/home/` for scripts)

Sizes are desktop (1440px wide) unless a phone size is given.

---

## 1. Rules for the whole site

### 1.1 Titles are medium weight
- **Every page title and section title is weight 500 (medium), at every screen width.** That means every `h1` and `h2` (not `.sr-only` ones) and the contact question (`.l-contact__q`).
- **Any other text over 32px is also 500.** This covers big numbers and large card titles.
- **Exceptions:**
  - the MD Thermochrome signature mark (`.l-sign__mark`) keeps its own weight;
  - the figures in the "Kamino in numbers" cards are regular (400), see 2.2.
- **Leave smaller headings regular**, such as the 24px point titles and the 16px FAQ questions.
- **How:** set this on the title styles and tokens directly. The prototype used a small script that tags text over 32px; it's only a stand-in for doing it in the type styles.

### 1.2 Title sizes
- **Section titles (`--l-title-size`):** 44px at every width. They were fluid: 30px on phones and about 42px at 1440.
- **Homepage hero title (`--l-display-size`):** `clamp(44px, 3.6vw, 52px)`. Never smaller than 44px on phones (was 38px), and 52px on wide screens.
- **Exceptions:**
  - Kamino ONE title: 64px on desktop (see 2.7).
  - Sign for Alpha title: 72px on desktop (see 2.11).

### 1.3 The "2-column head"
Most section heads now use one layout, called the 2-column head:
- **Left column:** the title. When a title has a black part and a grey part, the grey part is a span inside the `h2`.
- **Right column:** the paragraph, then the buttons if there are any.
- **Desktop columns:** `grid-template-columns: minmax(0, 1fr) minmax(0, 40%)`, `column-gap: 48px`, `align-items: start`, left-aligned.
- **Title width:** max 14em, with no right padding.
- **Paragraph:** no margin, max 28em.
- **Buttons:** a flex row with an 8px gap, 28px below the paragraph.
- **Below 900px:** one column, 20px between title and paragraph. Buttons sit 24px below the paragraph.

Markup in the prototype (the class names come from the production CSS):

```html
<div class="l-pkhead l-cstack__head--split" data-align="start" data-level="2">
  <h2 class="l-pkhead__title">Black part <span class="l-pkhead__grey">grey part</span></h2>
  <div class="l-cstack__intro">
    <p class="l-pkhead__tagline">Paragraph…</p>
    <div class="l-cstack__actions"><!-- buttons, if any --></div>
  </div>
</div>
```

### 1.4 Gap between a 2-column head and its content
- **One gap for every 2-column head:** 72px on desktop and 44px at 720px and below. Name it `--split-gap`.
  - 72px is the site's smallest section gap (`--l-hub-gap`), and 44px is the hub's phone head gap.
  - It replaces the old 32px gaps on the stacking sections and the 64px gaps on Partner and Kamino ONE.
- **Where it applies:**
  - the partner statement and the cards below it;
  - both credit and yield stacks;
  - Kamino ONE (head to window);
  - commodity (head to card);
  - Kamino in numbers (head to cards).

### 1.5 Grey part of split titles
- **On white:** the grey text (`.l-pkhead__grey`) is lighter, `#8a8a8a` (was `#737373`). That's 3.5:1 contrast, which is fine for type this large.
- **In dark sections:** keep the dark theme's own grey (`var(--l-fg-3)`).
- **Kamino ONE and Partners:** these two dark sections use `#ffffffa3` for the grey and the paragraph.

---

## 2. Homepage, top to bottom

### 2.1 Section order
The new order is:
1. Hero
2. Logo marquee
3. Products
4. **Kamino in numbers** (moved up: it used to come after the commodity section)
5. Commodity ("Financing real-world commodity trade")
6. Partner statement ("You don't need to build from scratch…")
7. Vision
8. Credit solutions
9. Yield solutions
10. Kamino ONE
11. Partners ("Trusted by industry leaders")
12. Track record
13. Feed
14. Sign for Alpha

### 2.2 Kamino in numbers (stat cards). Needs the files in `handoff/numbers/`
This replaces the old stats band. It used to have a hidden title and a plain band of four figures. It's now a section of its own with a visible title and light-blue cards in an auto slider. Design reference: Figma file `l3XfrgfTO8YnrM1vkuWCR6`, node `5585:124633`.

**Section**
- **Title:** "Kamino in numbers", a normal visible `h2` on the left margin, on one line.
- **Spacing:** padding top is 2 × the section gap and padding bottom is 1 × the section gap (`--l-hub-gap`, 144px at desktop). That's 288px of padding above the title and about 310px from the cards to the next section's title, so it reads as its own section.

**Cards**
- **Background:** `stat-card.svg`, 329 × 217px. It's the card shape from Figma, in river blue (`#BCDEEC`), with punched-through dots, a soft inner shadow and a 22% white inner edge. Use it stretched to the card: `background: url(stat-card.svg) 0 0 / 100% 100% no-repeat`.
- **Size:** `width: min(329px, 78vw)`, `aspect-ratio: 329.369 / 216.661`, padding `20px 21px`.
- **Label:** the existing mono label, black, top-left, max 20ch wide.
- **Figure:** bottom-left, black, **regular weight (400)**, an exception to the over-32px-is-medium rule. 64px on a 329px card, scaled with the card (`font-size: min(64px, 22.27cqw)` with `container-type: inline-size` on the card), `letter-spacing: -.03em`, `line-height: 1`.
- **Stats:** the same four as before: Total value locked $1.3B, Loans originated $21B, Lending markets 52, Tokenized assets listed 110. The count-up animation is kept.

**Slider behaviour** (in `stat-slider.js`)
- **Layout:** the row runs edge to edge across the screen. The script copies the four cards (copies are `aria-hidden`) so there are always cards on both sides, and the loop is endless.
- **Resting card:** each card stops with its left edge exactly on the title's left edge. It holds for **2.5s**, then eases to the next card in 650ms using `cubic-bezier(.7, 0, .2, 1)`.
- **Zoom:** as a card settles it **grows 8% from its centre**, so the gaps on both sides shrink equally. It also lifts with a soft drop shadow: `drop-shadow(0 10px 14px #0000001a)`, which follows the card's shape and holes.
  - The grow and shadow start 0.3s into the move and take 0.55s.
  - The card that's leaving settles back over 0.3s.
- **Gap:** 40px between cards, wider than the grid gap, to leave room for the zoom.
- **Pausing:** it stops when off screen. With reduced motion it stays on the first card.
- **Expected markup:** the script expects `#numbers .l-statmarq > .l-statmarq__track > dl.l-statcards` with `.l-hubstats__stat` cards, and `#numbers-title` for the left edge. Adapt the selectors to your component.

**Files in `handoff/numbers/`**
- `stat-slider.js`: the slider.
- `numbers.css`: all of this section's CSS.
- `stat-card.svg`: the card shape.

### 2.3 Commodity section
- **Head:** a 2-column head.
  - **Title:** "Financing real-world commodity trade". The old grey part, "through Kamino Institutional Yield", is removed.
  - **Paragraph:** "Deposits in Institutional Commodity Yield finance short-term commodity trades, each covered by cash in escrow or by goods worth more than the loan."
  - **No buttons in the head.**
- **Card:**
  - Remove the paragraph that used to be inside it (it became the head paragraph above).
  - Keep the card's small title, "Institutional Commodity Yield", and everything else in it.
- **Video:** the dark fade over the ship video (`.l-iycomm__fade`) is now **40% opacity**.

### 2.4 Partner statement
- **Before:** the eyebrow "Your onchain partner" with one long sentence below it that lit up word by word.
- **Now:** a 2-column head, with no eyebrow and no buttons:
  - **Title:** "You don't need to build from scratch" with the grey part "to bring your business onchain."
  - **Line breaks:** in this title the grey part runs straight on from the black, instead of starting a new line, and the whole title is balanced: `text-wrap: balance` on the `h2`, `display: inline` on its grey span. That gives three even lines at desktop: "You don't need to build / from scratch to bring / your business onchain." With the grey on its own line it broke into two short black lines over one long grey line.
  - **Paragraph:** "You need a trusted partner with proven, scalable infrastructure that can unlock new value for your business and your customers."

### 2.5 Credit solutions and Yield solutions
These use the 2-column head and the 72px gap (section 1). No other changes in this pass.

### 2.6 Kamino ONE: entrance from the gradient
The white-to-black gradient band between Yield solutions and Kamino ONE (`.l-darkfall`) went on too long as plain black before Kamino ONE appeared. Kamino ONE now slides up sooner, so its title comes in while the gradient is still on screen.
- **Overlap:** Kamino ONE's negative top margin is now 38.5% of the band's height, `calc(max(130vw, 125vh) * .385)`. That's 720px at 1440 × 900; it was `35vh` (315px). Tying it to the band (whose height is `max(130vw, 125vh)`) means the title lands on the same dark part of the gradient at every screen size. A fixed `80vh` put the white title over the light blue on phones.
- **Fade:** the overlap and the fade are now separate values. Kamino ONE's top still fades from transparent to black over `35vh`, so the join stays soft:
  ```css
  .l-one-dark {
    --darkfall-overlap: calc(max(130vw, 125vh) * .385);
    --darkfall-fade: 35vh;
    margin-top: calc(-1 * var(--darkfall-overlap));
    background: linear-gradient(to bottom, #0000 0, #000 var(--darkfall-fade));
  }
  ```

### 2.7 Kamino ONE: title and paragraph
- **Title:** just **"Kamino ONE"**, set in capitals with `text-transform: uppercase`, so screen readers still read the name normally.
  - Size: **64px** from 900px up, and the 44px title size below that.
  - The grey part, "the engine for onchain swaps", is removed from the title.
- **Paragraph:** now opens with that phrase: "Kamino ONE is the engine for onchain swaps. It finds the best price across 16 aggregators and more than 80 venues on Solana. Add the engine behind Kamino Swap to your product with one integration."
- **Buttons:** same two as before ("Explore Kamino ONE", "Explore the docs"). On phones they stack full width.

### 2.8 Kamino ONE: the window (desktop, 1100px and up)
The swap scene and the closing note with its figures now share one big rounded panel. The figures are "$5B+ swapped on Kamino Swap" and "99.944% of quoted output delivered".

**Markup:** wrap the scene (`.l-one__wide`), the phone list (`.l-one__list`) and the closing strip (`.l-one__close`) in one `<div class="l-one__window">`.

**Window:**
- `--split-gap` (72px) below the head;
- `border-radius: var(--l-radius-xl)` (16px);
- `overflow: hidden`;
- a hairline edge, `box-shadow: inset 0 0 0 1px #ffffff1f`, so the dark corner still reads on the black section;
- the scene inside has no frame radius, no frame background and no ground background, so the window's own background shows through.

**Closing strip:** inside the window, under the three UI panels: `margin: 0 48px`, `padding: 32px 0 44px`, a 1px top border in the theme's line colour. All text is white, the note at 72% white and the figure labels at 50% white.

**Background:**
- **Stand-in for now:** a simple 45° linear gradient, dark at the top-left corner and lighter blue at the bottom-right:
  ```css
  background: linear-gradient(135deg, #141518 0%, #141518 35%, #12437b 72%, #4682ad 100%);
  ```
  In CSS, `135deg` is the diagonal that runs from top-left to bottom-right.
- **The colours:** very dark grey `#141518` instead of black, then lake `#12437B`, then a steel blue `#4682AD`. The steel blue replaces the pale Kamino blues in the corner so the white figures stay readable there.
- **Final version:** the brand "dark angle" background, with the same three colours swapped in. In the prototype it's drawn by the kamino-backgrounds renderer. That isn't part of this handoff.
- **Below 1100px:** the scene is hidden and the wrapper is unstyled. Mobile is unchanged.

### 2.9 Partners ("Trusted by industry leaders", dark section)
In each partner story, the **category pill** has moved:
- **Before:** it floated over the picture.
- **Now:** it sits in the text column directly above the story title. This applies to all six pills: Tokenized stocks, Wallet, Vault curator, Asset issuer ×2, Mobile.
- **Pill styles:**
  - normal flow, aligned left, 16px above the title;
  - **10px text** (was 12px) with a 10px line height;
  - otherwise unchanged: white text, white border at 32%, white fill at 8%, fully rounded.
- **Gotcha:** the pill's colour comes from `--l-landpartners-tone`, which was set on the picture panel. In the text column it has to be set again, to `#fff`.
- **Screen readers:** the pill now sits outside the `aria-hidden` picture panel, so it's read out.

### 2.10 Track record
**Fit one screen (desktop, over 1100px)**
- The intro paragraph, the big number and the stat tabs now fit in one screen height, leaving room for the nav. The "Audited by" row below doesn't need to fit.
- The big-number row had a fixed minimum height (300–460px), which left a tall empty band. It now shrinks with the screen height:
  ```css
  .l-record .l-recstage__over {
    grid-template-rows: minmax(clamp(210px, calc(100svh - 515px), clamp(300px, 30vw, 460px)), auto) auto;
  }
  ```
  (515px ≈ paragraph + gaps + tabs + room for the nav.)

**Highlight**
- The text: "A track record you can trust. $620+ billion in volume processed, 4+ years live in production, and a battle-tested technology stack."
- **White** (lit) up to and including "processed,"; everything after that stays grey.
- **Gotcha:** the lit style (`.l-lit__on`) is `white-space: nowrap`, so one long lit span won't wrap and runs off the page. Split the lit part into phrases, each in its own lit span, and chain their timings so it still reads as one sweep. The prototype uses about 27ms per character:
  ```html
  <span class="l-lit__on" style="--lit-delay:0ms;--lit-time:378ms">A track record</span>
  <span class="l-lit__on" style="--lit-delay:378ms;--lit-time:378ms">you can trust.</span>
  <span class="l-lit__on" style="--lit-delay:756ms;--lit-time:351ms">$620+ billion</span>
  <span class="l-lit__on" style="--lit-delay:1107ms;--lit-time:243ms">in volume</span>
  <span class="l-lit__on" style="--lit-delay:1350ms;--lit-time:270ms">processed,</span>
  4+ years live in production, and a battle-tested technology stack.
  ```

### 2.11 Sign for Alpha
**Title:** 72px from 900px up. On tablets and phones it stays at the 44px title size.

---

## 3. Solutions pages

### 3.1 Eyebrows
- **Rule:** the small line above the header title is just the solution name, without "Kamino". For example, "Off-Chain Collateral" (was "Kamino Off-Chain Collateral"). The browser tab title can keep "Kamino".
- **Eyebrow style:** Aeonik **semibold (600), 14px**, normal case, no extra letter spacing. Before, it was the 12px mono uppercase label.

### 3.2 Off-Chain Collateral page
- **Titles:** medium weight (rule 1.1).
- **Fixed-rate loans:** the title and its line of text are **top-aligned** with the "Facility terms" card beside them (`align-items: start` on the section grid). Before, they were centred vertically. Other side-by-side sections will get the same treatment later.

---

## Files

- `handoff/numbers/stat-slider.js`: the Kamino in numbers slider (2.2).
- `handoff/numbers/numbers.css`: that section's CSS (2.2).
- `handoff/numbers/stat-card.svg`: the stat card shape (2.2).
