# Account for expanded rows in virtual scrolling

Reserve the configured detail height in virtual window boundaries, spacer height, and scroll-to-row calculations, then replace it with the rendered height when an expanded detail row measures taller than that minimum. Measured heights are re-read after mount, keyed per row, dropped on collapse and on teardown, and applied with scroll anchoring so the visible row stays put when content above it grows.
