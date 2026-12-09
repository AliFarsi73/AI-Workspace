# German neural voice comparison

Research snapshot dated 2026-12-09. The failed preview used concatenative eSpeak NG audio. The revised preview uses neural Piper WAV synthesis offline, then serves MP3s from the app. Piper uses eSpeak-ng for phonemization. The neural model generates the sound.

| Option | Assessment |
| --- | --- |
| [Open Home Foundation Piper](https://github.com/OHF-Voice/piper1-gpl) | Selected. GPL-3.0 engine, v1.9.0 released 2026-12-03. CPU inference with German ONNX models. No API billing, and no engine or weights in the app bundle. Review voice-card terms for each model. The older [rhasspy implementation](https://github.com/rhasspy/piper) is archived. |
| [Sherpa-ONNX](https://github.com/k2-fsa/sherpa-onnx) | Maintained Apache-2.0 alternative runtime, v2.0.4 released 2026-12-09. Publishes model packs used for this comparison. Can run offline on CPU. Model and dataset licensing remain separate. Its offline recognition runtime provided a separate listening proxy. |
| [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) | Apache-2.0 repository with German multilingual synthesis. Larger model and inference setup. Evaluate if Piper needs replacement and the model artifacts and local hardware are available. |
| [Idiap Coqui TTS](https://github.com/idiap/coqui-ai-TTS) | Maintained fork of the MPL-2.0 engine. XTTS supports German under separate Coqui Public Model License terms. Heavier inference and different model terms make it a lower priority for this preview. |
| [Deepgram Aura-2 German](https://github.com/deepgram/deepgram-js-sdk/blob/main/src/api/types/SpeakV1Model.ts) | Hosted fallback candidate with named German voices. A live provider, its rates, data terms and owned spending limit would require separate approval. |

## Samples and course voice

Open **Stimmen vergleichen** in the preview for three labeled players and the common script. Neutral Thorsten and the expressive profile use the same speaker with different models and delivery. Kerstin is a different speaker. Thorsten high is the course default because it uses a higher native sampling rate than Kerstin and gave the strongest automatic result on the initial comparison. The shorter final script was fully recovered by the expressive sample in the offline check. The neutral default had an article substitution and Kerstin had more substitutions. These results inform the comparison and do not establish perceptual voice quality.

| App file | Piper model | Dataset terms from the packaged model card |
| --- | --- | --- |
| [thorsten.mp3](thorsten.mp3) | `de_DE-thorsten-high`, 22.05 kHz | [Thorsten-Voice](https://github.com/thorstenMueller/Thorsten-Voice), CC0 |
| [kerstin.mp3](kerstin.mp3) | `de_DE-kerstin-low`, 16 kHz | [Kerstin](https://github.com/rhasspy/dataset-voice-kerstin), CC0 |
| [thorsten-expressive.mp3](thorsten-expressive.mp3) | `de_DE-thorsten_emotional-medium`, 22.05 kHz, speaker preset `amused` | [Thorsten-Voice](https://github.com/thorstenMueller/Thorsten-Voice), CC0 |

The lead verified the three [Sherpa-ONNX release archive](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models) SHA-256 digests against GitHub release metadata and inspected each packaged model card. The exact model packs are `vits-piper-de_DE-thorsten-high.tar.bz2`, `vits-piper-de_DE-kerstin-low.tar.bz2`, and `vits-piper-de_DE-thorsten_emotional-medium.tar.bz2`. Voice comparison used the script in [voices.json](voices.json), common length scale 1.02, and FFmpeg normalization at −19 LUFS with a −2 dBTP target. All files are mono, 24 kHz MP3 at 56 kb/s. The course voice used length scale 1.12 for A2 and 1.02 for B1. Archive files, model weights, training data and synthesis tooling are scratch inputs. Only the synthesized project text is shipped.

The 36 course files in `../audio/` use `<scenario>-<level lowercase>-<1-based turn>-<main|help>.mp3`. Regenerate the relevant clips when a source line changes. Browser playback, decoding, signal metrics, and offline recognition help catch delivery failures, clipping and intelligibility anomalies. A fluent human listener still needs to judge naturalness, rhythm and listening effort on target devices.
