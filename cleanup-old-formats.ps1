# Block Down: remove the old push-rules game (one-time cleanup).
#
# Deletes the old formats (companion easy puzzle, six-tier/two-tier, portals, story door, shop,
# old generators and solver), their tests, unused art, dev diagnostics, the _backup folders and the
# stale dist/ build. Commit your work first: anything committed can be restored from git, but
# files that were never committed (possibly the _backup folders) are gone for good once deleted.
#
# Run from the repo root:   powershell -ExecutionPolicy Bypass -File .\cleanup-old-formats.ps1
# Then:                     npm run type-check; npm run lint; npm run test

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

$answer = Read-Host "Delete the old-format files listed in this script? Commit first if you want them in git history. (y/n)"
if ($answer -ne 'y') { Write-Host 'Nothing deleted.'; exit 0 }

$paths = @(
  'src\shared\puzzle.ts',
  'src\shared\puzzle.test.ts',
  'src\shared\solutionReplay.ts',
  'src\shared\backtrackingGenerator.ts',
  'src\shared\backtrackingGenerator.test.ts',
  'src\shared\blockDownGenerator.ts',
  'src\shared\blockDownGenerator.test.ts',
  'src\shared\dailyRhythm.test.ts',
  'src\shared\difficultyTiers.ts',
  'src\shared\themes.ts',
  'src\shared\trails.ts',
  'src\server\core\howto.ts',
  'src\server\core\howto.test.ts',
  'src\server\core\scoreVerification.ts',
  'src\server\core\scoreVerification.test.ts',
  'src\server\core\puzzle.test.ts',
  'src\client\screens',
  'src\client\constants',
  'src\client\types.ts',
  'src\client\splash.test.ts',
  'src\client\assets\daily-splash.jpg',
  'src\client\assets\loading-splash.jpg',
  'src\client\components\DailyTierDropdown.tsx',
  'src\client\components\DailyTierDropdown.test.ts',
  'src\client\components\DifficultyBadge.tsx',
  'src\client\components\GameBoard.tsx',
  'src\client\components\HexagonBlock.tsx',
  'src\client\components\isometric.ts',
  'src\client\components\IsometricBoard25D.tsx',
  'src\client\components\IsometricBoard25D.test.ts',
  'src\client\components\LightWhispIcon.tsx',
  'src\client\components\MiniTutorialModal.tsx',
  'src\client\components\pixelArt25DSprites.ts',
  'src\client\components\PixelSprite.tsx',
  'src\client\components\PuzzleShape.tsx',
  'src\client\components\ScoreCardModal.tsx',
  'src\client\components\SentinelCharacter.tsx',
  'src\client\components\SettingsModal.tsx',
  'src\client\components\SplashLoader.tsx',
  'src\client\components\StarParMeter.tsx',
  'src\client\components\StarParMeter.test.ts',
  'src\client\components\themeStyles.ts',
  'src\client\components\TierGlyph.tsx',
  'src\client\components\TutorialModal.tsx',
  'src\client\components\WelcomeModal.tsx',
  'src\client\utils\backtrackingGenerator.ts',
  'src\client\utils\boardCoordinates.ts',
  'src\client\utils\boardCoordinates.test.ts',
  'src\client\utils\device.ts',
  'src\client\utils\device.test.ts',
  'src\client\utils\generateSamples.test.ts',
  'src\client\utils\puzzle.ts',
  'src\client\utils\puzzle.test.ts',
  'src\client\utils\puzzleSolver.ts',
  'src\client\utils\puzzleSolver.test.ts',
  'src\client\utils\scoreCard.ts',
  'src\client\utils\themes.test.ts',
  'src\client\utils\useAutoFocus.ts',
  'public\characters',
  'public\pixel-puzzle-board.jpg',
  'public\pixel-robot-running.jpg',
  'public\pixel-trophy-bot.jpg',
  'public\preview.jpg',
  'scripts',
  '_backup-15x15-generator-2026-11-30',
  '_backup-board-art-2026-11-30',
  '_backup-currency-removal-2026-11-30',
  '_backup-game-changes-2026-11-30',
  '_backup-generator-2026-11-30',
  '_backup-ios-board-fix-2026-11-30',
  '_cleanup-backup-2026-11-30',
  'src\client\utils.ts',
  'tools\batch_consistency_test.mjs',
  'tools\batch_consistency_test.ts',
  'tools\diag.mjs',
  'tools\diag.ts',
  'tools\generate_interactive_samples.ts',
  'tools\generate_samples.mjs',
  'tools\generate_samples.ts',
  'tools\test_backtracking.ts',
  'tools\test_block_interactions.ts',
  'tools\test_diag.ts',
  'tools\test_fast.ts',
  'tools\test_hard_tuning.ts',
  'tools\test_long_slides.ts',
  'tools\test_puzzle.ts',
  'tools\trace_scramble.ts',
  'tools\trace_solve.ts',
  'dist'
)

$removed = 0
foreach ($p in $paths) {
  if (Test-Path -LiteralPath $p) {
    Remove-Item -LiteralPath $p -Recurse -Force
    Write-Host "removed  $p"
    $removed++
  }
}
Write-Host ""
Write-Host "Removed $removed of $($paths.Count) old paths (the rest were already gone)."
Write-Host "Next: npm run type-check; npm run lint; npm run test"
