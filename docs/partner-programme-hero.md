# B2B partner hero design

The hero follows the user-supplied `Samerika Solar Partner Programme Hero.png`: a navy/orange title, programme badge, curved rooftop photograph, company badge, benefits card, working enquiry/login buttons and a four-column benefit strip. The existing website navigation remains intact, including the boxed B2B action beside Apply for Subsidy.

The user confirmed that the reference's 500+ partners, 10,000+ installations, 100 MW+ and 15+ states are design examples. They are deliberately replaced by programme benefits, without numerical claims.

## Files

- Hero: `components/partner-programme-hero.tsx`
- Responsive styling: `app/b2b-semrika/hero.css`
- Production photo: `public/images/partner-programme-team.webp`
- Original generated photo: `/Users/asjadmac/.codex/generated_images/01a2c816-5bf3-7831-8543-a56e306976b3/exec-41bc40bb-2aaf-47dd-89eb-5ea630cef884.png`

The production photo was generated using the built-in image_gen tool with the supplied design as its edit reference, then converted lossily to WebP at quality 86 for website delivery. It is illustrative artwork; it is labelled as such on the page. All labels, navigation, benefit text, controls and wave graphics are HTML/CSS/SVG, not embedded screenshot controls.

## Final generation prompt

Edit the supplied Samerika website reference into ONE clean photographic hero asset only, landscape 3:2 composition. Keep the same two Indian male solar installation technicians, same faces and navy/orange high visibility workwear, one white hard hat and one orange hard hat with small Samerika logos, looking at the same tablet. Keep realistic rooftop blue photovoltaic panels, green trees and clear pale blue sky, premium natural daylight. Remove ALL website UI, navigation, headline, buttons, benefit card, brand badge, statistics, white gradient panels and orange/blue swoosh graphics. Reconstruct a seamless full photographic scene behind those removed elements. Frame both men from helmet to hips, standing together in LEFT HALF to center of frame, leaving right third as open solar panels and sky for a separately rendered HTML benefit panel. Upper third mostly clean sky. No text anywhere except the existing small Samerika uniform/helmet logos. This is a production website photo, not a screenshot or mockup. High resolution, natural accurate hands, no extra people.

## Validation

Production build, TypeScript and scoped ESLint passed. Browser checks covered widths 320, 390, 768, 1024, 1440 and 1754 pixels, image loading, content bounds, enquiry and partner-login navigation, and runtime errors. Desktop/mobile screenshots and the dark theme were visually reviewed. Additional checks at 901, 1024 and 1199 pixels confirmed that text does not overlap the photograph. The enquiry backend is unchanged by this visual update.
