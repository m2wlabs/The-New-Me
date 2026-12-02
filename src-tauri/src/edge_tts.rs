use msedge_tts::tts::client::tokio_runtime::connect_async;
use msedge_tts::tts::SpeechConfig;
use msedge_tts::voice::tokio_runtime::get_voices_list_async;
use msedge_tts::voice::Voice;
use serde::Serialize;
use std::sync::OnceLock;

/// Hermes Agent's free TTS default: Microsoft Edge's online Read Aloud voices.
const DEFAULT_VOICE: &str = "en-US-AriaNeural";
const AUDIO_FORMAT: &str = "audio-24khz-48kbitrate-mono-mp3";

static VOICES: OnceLock<Vec<Voice>> = OnceLock::new();

/// Converts a short voice name (`en-US-AriaNeural`) to the full name the Edge
/// service expects. This avoids downloading the full voice catalog just to speak.
fn resolve_voice_name(voice: &str) -> String {
    let fallback = "Microsoft Server Speech Text to Speech Voice (en-US, AriaNeural)".to_string();
    let Some((locale, name)) = voice.trim().rsplit_once('-') else {
        return fallback;
    };
    let locale_valid = locale.split('-').count() >= 2
        && locale.split('-').all(|part| {
            !part.is_empty() && part.chars().all(|c| c.is_ascii_alphanumeric())
        });
    let valid = locale_valid
        && !name.is_empty()
        && name.chars().all(|c| c.is_ascii_alphanumeric());
    if !valid {
        return fallback;
    }
    format!("Microsoft Server Speech Text to Speech Voice ({locale}, {name})")
}

/// The crate builds the SSML body verbatim, so reply text must be escaped.
fn escape_ssml(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

async fn voices() -> Result<Vec<Voice>, String> {
    if let Some(list) = VOICES.get() {
        return Ok(list.clone());
    }
    let list = get_voices_list_async()
        .await
        .map_err(|e| format!("Could not load Microsoft Edge voices: {e}"))?;
    let _ = VOICES.set(list.clone());
    Ok(list)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgeVoice {
    short_name: String,
    name: String,
    locale: String,
    gender: String,
    friendly_name: String,
}

#[tauri::command]
pub async fn edge_tts_voices() -> Result<Vec<EdgeVoice>, String> {
    let list = voices().await?;
    let mut out: Vec<EdgeVoice> = list
        .into_iter()
        .filter_map(|v| {
            let short_name = v.short_name?;
            Some(EdgeVoice {
                short_name,
                name: v.name,
                locale: v.locale.unwrap_or_default(),
                gender: v.gender.unwrap_or_default(),
                friendly_name: v.friendly_name.unwrap_or_default(),
            })
        })
        .collect();
    out.sort_by(|a, b| {
        let a_default = a.short_name.eq_ignore_ascii_case(DEFAULT_VOICE);
        let b_default = b.short_name.eq_ignore_ascii_case(DEFAULT_VOICE);
        b_default
            .cmp(&a_default)
            .then_with(|| a.locale.cmp(&b.locale))
            .then_with(|| a.short_name.cmp(&b.short_name))
    });
    Ok(out)
}

#[tauri::command]
pub async fn edge_tts_speak(
    text: String,
    voice: String,
    rate: i32,
) -> Result<tauri::ipc::Response, String> {
    let text = text.trim();
    if text.is_empty() {
        return Err("There is nothing to read aloud.".into());
    }

    // Don't load the 300+ voice catalog on the speech path: the first spoken
    // sentence would otherwise wait for that request. Resolve the short name
    // directly and only fall back to Aria for anything malformed.
    let config = SpeechConfig {
        voice_name: resolve_voice_name(voice.trim()),
        audio_format: AUDIO_FORMAT.to_string(),
        pitch: 0,
        // Edge expects a percentage offset from normal speed (-50..=100).
        rate: rate.clamp(-50, 100),
        volume: 0,
    };

    let mut client = connect_async()
        .await
        .map_err(|e| format!("Could not connect to Microsoft Edge speech: {e}"))?;
    let audio = client
        .synthesize(&escape_ssml(text), &config)
        .await
        .map_err(|e| format!("Microsoft Edge speech failed: {e}"))?;
    if audio.audio_bytes.is_empty() {
        return Err("Microsoft Edge returned no audio.".into());
    }
    Ok(tauri::ipc::Response::new(audio.audio_bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escapes_ssml_markup() {
        assert_eq!(
            escape_ssml("a & b < c > d"),
            "a &amp; b &lt; c &gt; d"
        );
    }

    #[test]
    fn resolves_short_voice_names() {
        assert_eq!(
            resolve_voice_name("en-US-AriaNeural"),
            "Microsoft Server Speech Text to Speech Voice (en-US, AriaNeural)"
        );
        assert_eq!(
            resolve_voice_name("en-US-AvaMultilingualNeural"),
            "Microsoft Server Speech Text to Speech Voice (en-US, AvaMultilingualNeural)"
        );
        assert_eq!(
            resolve_voice_name("zh-CN-liaoning-XiaobeiNeural"),
            "Microsoft Server Speech Text to Speech Voice (zh-CN-liaoning, XiaobeiNeural)"
        );
    }

    #[test]
    fn falls_back_for_unknown_voice_names() {
        let aria = "Microsoft Server Speech Text to Speech Voice (en-US, AriaNeural)";
        assert_eq!(resolve_voice_name(""), aria);
        assert_eq!(resolve_voice_name("en-US"), aria);
        assert_eq!(resolve_voice_name("x'/><script>"), aria);
    }
}
