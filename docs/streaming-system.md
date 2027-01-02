# Prototype streaming and swipe contract
Goal: a single responsive gesture-to-playback admission path with bounded speculative video loading. The current visible video is never detached to prewarm. Only the spare may load a single following clip. Preserve route choices, six scores, media URLs, player dimensions, fullscreen, and production/APK.

Network: data-saver/offline block speculative work; cellular/unknown/slow links wait for complete current-video buffer; strong Wi-Fi can warm when sufficient playable runway exists; no third decoder/network stream for speculative loop fades on constrained links. On stall abort only speculative work and let existing recovery handle visible playback. Wait for the same URL already warmed rather than reload.

Gesture: touch/mouse/wheel/keyboard go through one admission gate; while a transition is loading, repeated gestures do not increment the index or cancel the pending decoder. Preserve visible scene and show a subtle delayed loading status; clear on ready/error/exit. First-run swipe hint remains until a successfully displayed next scene. Do not mark hint learned on mere impression. Real input acknowledgment, not arbitrary fast animation.

Verification: baseline red unit cases, green policy cases; browser on emulated strong Wi-Fi, 4G, weak 1.5 Mbps, repeat taps/swipes, forward/back/choice, audio/finale. Test first frame and all 30 scenes; no analytics. Publish prototype only after green.
