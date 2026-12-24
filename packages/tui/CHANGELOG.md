# Changelog

## [Unreleased]

## [0.2.2] - 2026-12-24

## [0.2.1] - 2026-12-22

## [0.2.0] - 2026-12-22

### Breaking Changes

- Removed LaTeX math rendering from `Markdown`: the `renderLatex` option and the exported `renderLatex` function and `RenderLatexOptions` type are gone. Math delimiters now render as plain Markdown text
- Removed the unused `isPunctuationChar` from `utils`

### Added

- `[Image #N]` attachment markers in `Editor` are treated as atomic units for cursor movement, word navigation, wrapping, and deletion.

### Fixed

- Fixed slow wrapping, truncation and overlay compositing of non-ASCII text: they ran `Intl.Segmenter` on every non-ASCII run instead of splitting characters that always stand alone, and Greek and Cyrillic now count as such. Wrapping a Cyrillic paragraph is about 8 times faster, compositing an overlay over it about 20 times ([#6665](https://github.com/earendil-works/pi/issues/6665))
- Fixed regular mode processing and comparing every transcript line on every frame (working indicator, typing, streaming): rows above the screen whose line did not change reuse the last frame's result, and lines are kept without their trailing reset. A frame of a 50,000-line transcript takes about 8 ms instead of 57 ms, and the renderer holds about 40 MB less ([#6665](https://github.com/earendil-works/pi/issues/6665))
