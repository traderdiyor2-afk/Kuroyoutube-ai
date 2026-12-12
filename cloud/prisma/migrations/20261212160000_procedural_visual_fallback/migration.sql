-- A no-key procedural SVG fallback is used only when hosted free image providers are unavailable.
ALTER TYPE "VisualSource" ADD VALUE IF NOT EXISTS 'PROCEDURAL';
