use std::fs;
use std::path::PathBuf;
use std::time::Duration;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct LyricsConfigDisk {
    #[serde(default)]
    spicy_api_key: String,
    #[serde(default = "default_true")]
    prefer_spicy: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize)]
pub struct LyricsConfigPublic {
    pub has_spicy_key: bool,
    pub spicy_key_preview: Option<String>,
    pub prefer_spicy: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricsSyllable {
    pub text: String,
    pub start_ms: u64,
    pub end_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_part_of_word: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricsLine {
    pub start_ms: u64,
    pub end_ms: u64,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub words: Option<Vec<LyricsSyllable>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_opposite_aligned: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub is_instrumental: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricsPayload {
    pub track_id: String,
    pub provider: String,
    pub sync_type: String,
    pub lines: Vec<LyricsLine>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plain_text: Option<String>,
    pub cached: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_note: Option<String>,
}

fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Uygulama veri dizini alınamadı: {e}"))?;
    let dir = base.join("lyrics");
    fs::create_dir_all(&dir).map_err(|e| format!("Şarkı sözü dizini oluşturulamadı: {e}"))?;
    Ok(dir.join("config.json"))
}

fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Uygulama veri dizini alınamadı: {e}"))?;
    let dir = base.join("cache").join("lyrics");
    fs::create_dir_all(&dir).map_err(|e| format!("Söz önbellek dizini açılamadı: {e}"))?;
    Ok(dir)
}

fn read_config_disk(app: &AppHandle) -> LyricsConfigDisk {
    let Ok(path) = config_path(app) else {
        return LyricsConfigDisk {
            spicy_api_key: String::new(),
            prefer_spicy: true,
        };
    };
    let Ok(raw) = fs::read_to_string(path) else {
        return LyricsConfigDisk {
            spicy_api_key: String::new(),
            prefer_spicy: true,
        };
    };
    serde_json::from_str::<LyricsConfigDisk>(&raw).unwrap_or(LyricsConfigDisk {
        spicy_api_key: String::new(),
        prefer_spicy: true,
    })
}

fn write_config_disk(app: &AppHandle, cfg: &LyricsConfigDisk) -> Result<(), String> {
    let path = config_path(app)?;
    let serialized = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("Şarkı sözü ayarları serileştirilemedi: {e}"))?;
    fs::write(path, serialized)
        .map_err(|e| format!("Şarkı sözü ayarları kaydedilemedi: {e}"))
}

fn mask_key(key: &str) -> Option<String> {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return None;
    }
    let chars: Vec<char> = trimmed.chars().collect();
    if chars.len() <= 8 {
        return Some("••••".to_string());
    }
    let prefix: String = chars.iter().take(4).collect();
    let suffix: String = chars.iter().skip(chars.len() - 4).collect();
    Some(format!("{prefix}••••••{suffix}"))
}

fn to_public_config(cfg: &LyricsConfigDisk) -> LyricsConfigPublic {
    LyricsConfigPublic {
        has_spicy_key: !cfg.spicy_api_key.trim().is_empty(),
        spicy_key_preview: mask_key(&cfg.spicy_api_key),
        prefer_spicy: cfg.prefer_spicy,
    }
}

fn fnv1a_hex(input: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in input.as_bytes() {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

fn clean_track_title(title: &str) -> String {
    let mut cleaned = title.trim().to_string();
    for marker in [" (feat.", " [feat.", " (ft.", " [ft.", " - Remaster", " (Remaster", " - Live", " (Live"] {
        if let Some(idx) = cleaned.to_lowercase().find(&marker.to_lowercase()) {
            cleaned.truncate(idx);
        }
    }
    cleaned.trim().to_string()
}

fn primary_artist(artist: &str) -> String {
    artist
        .split(',')
        .next()
        .unwrap_or(artist)
        .trim()
        .to_string()
}

fn encode_uri_segment(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for byte in input.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*byte as char);
            }
            b' ' => out.push_str("%20"),
            _ => out.push_str(&format!("%{:02X}", byte)),
        }
    }
    out
}

fn extract_time_ms(val: &Value, keys: &[&str], duration_ms: u64) -> Option<u64> {
    for k in keys {
        if let Some(v) = val.get(*k) {
            if let Some(num) = v.as_f64() {
                if num < 0.0 {
                    continue;
                }
                // Spicy Lyrics timestamps are typically seconds when float < 10_000 and track > 20s
                if (duration_ms > 20_000 && num < 1_800.0 && num.fract() != 0.0)
                    || (duration_ms > 20_000 && num > 0.0 && num < 600.0 && !k.to_lowercase().contains("ms"))
                {
                    return Some((num * 1000.0).round() as u64);
                }
                return Some(num.round() as u64);
            }
            if let Some(s) = v.as_str() {
                if let Ok(num) = s.trim().parse::<f64>() {
                    if num >= 0.0 {
                        if duration_ms > 20_000 && num < 600.0 {
                            return Some((num * 1000.0).round() as u64);
                        }
                        return Some(num.round() as u64);
                    }
                }
            }
        }
    }
    None
}

fn parse_spicy_response(val: &Value, duration_ms: u64) -> Option<(String, Vec<LyricsLine>, Option<String>)> {
    let root = val
        .get("data")
        .or_else(|| val.get("lyrics"))
        .unwrap_or(val);

    let type_str = root
        .get("Type")
        .or_else(|| root.get("type"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_lowercase();

    let is_instrumental = type_str == "instrumental"
        || root
            .get("instrumental")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);

    if is_instrumental {
        return Some(("instrumental".to_string(), Vec::new(), None));
    }

    let content_arr = root
        .get("Content")
        .or_else(|| root.get("content"))
        .or_else(|| root.get("Lines"))
        .or_else(|| root.get("lines"))
        .and_then(|v| v.as_array());

    let Some(items) = content_arr else {
        return None;
    };

    if items.is_empty() {
        return None;
    }

    let mut lines: Vec<LyricsLine> = Vec::with_capacity(items.len());
    let mut has_syllables = false;
    let mut has_line_times = false;
    let mut plain_parts: Vec<String> = Vec::new();

    for item in items {
        let item_type = item
            .get("Type")
            .or_else(|| item.get("type"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_lowercase();

        let opposite = item
            .get("OppositeAligned")
            .or_else(|| item.get("oppositeAligned"))
            .and_then(|v| v.as_bool());

        let lead_syllables = item
            .get("Lead")
            .and_then(|l| l.get("Syllables").or_else(|| l.get("syllables")))
            .or_else(|| item.get("Syllables"))
            .or_else(|| item.get("syllables"))
            .or_else(|| item.get("words"))
            .and_then(|v| v.as_array());

        if let Some(syl_arr) = lead_syllables {
            let mut words = Vec::with_capacity(syl_arr.len());
            let mut line_text = String::new();
            for syl in syl_arr {
                let text = syl
                    .get("Text")
                    .or_else(|| syl.get("text"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                let start_ms = extract_time_ms(
                    syl,
                    &["StartTime", "startTime", "startMs", "start"],
                    duration_ms,
                )
                .unwrap_or(0);
                let end_ms = extract_time_ms(
                    syl,
                    &["EndTime", "endTime", "endMs", "end"],
                    duration_ms,
                )
                .unwrap_or(start_ms + 300);
                let part_of_word = syl
                    .get("IsPartOfWord")
                    .or_else(|| syl.get("isPartOfWord"))
                    .and_then(|v| v.as_bool());

                if !text.is_empty() {
                    if !line_text.is_empty()
                        && !line_text.ends_with(' ')
                        && !text.starts_with(' ')
                        && !part_of_word.unwrap_or(false)
                    {
                        // Leave syllable spacing natural unless explicitly separate words
                        line_text.push(' ');
                    }
                    line_text.push_str(&text);
                }

                words.push(LyricsSyllable {
                    text,
                    start_ms,
                    end_ms,
                    is_part_of_word: part_of_word,
                });
            }

            if !words.is_empty() {
                has_syllables = true;
                let line_start = extract_time_ms(
                    item.get("Lead").unwrap_or(item),
                    &["StartTime", "startTime", "startMs", "start"],
                    duration_ms,
                )
                .unwrap_or_else(|| words.first().map(|w| w.start_ms).unwrap_or(0));
                let line_end = extract_time_ms(
                    item.get("Lead").unwrap_or(item),
                    &["EndTime", "endTime", "endMs", "end"],
                    duration_ms,
                )
                .unwrap_or_else(|| words.last().map(|w| w.end_ms).unwrap_or(line_start + 3000));

                let trimmed = line_text.trim().to_string();
                if !trimmed.is_empty() {
                    plain_parts.push(trimmed.clone());
                }
                lines.push(LyricsLine {
                    start_ms: line_start,
                    end_ms: line_end.max(line_start + 200),
                    text: trimmed,
                    words: Some(words),
                    is_opposite_aligned: opposite,
                    is_instrumental: if item_type == "instrumental" {
                        Some(true)
                    } else {
                        None
                    },
                });
                continue;
            }
        }

        let text = item
            .get("Text")
            .or_else(|| item.get("text"))
            .or_else(|| item.get("words"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();

        let start_ms = extract_time_ms(
            item,
            &["StartTime", "startTime", "startMs", "start"],
            duration_ms,
        );
        let end_ms = extract_time_ms(
            item,
            &["EndTime", "endTime", "endMs", "end"],
            duration_ms,
        );

        if let Some(s_ms) = start_ms {
            has_line_times = true;
            if !text.is_empty() {
                plain_parts.push(text.clone());
            }
            lines.push(LyricsLine {
                start_ms: s_ms,
                end_ms: end_ms.unwrap_or(s_ms + 4000),
                text,
                words: None,
                is_opposite_aligned: opposite,
                is_instrumental: if item_type == "instrumental" {
                    Some(true)
                } else {
                    None
                },
            });
        } else if !text.is_empty() {
            plain_parts.push(text.clone());
            lines.push(LyricsLine {
                start_ms: 0,
                end_ms: 0,
                text,
                words: None,
                is_opposite_aligned: opposite,
                is_instrumental: None,
            });
        }
    }

    if lines.is_empty() {
        return None;
    }

    if has_line_times || has_syllables {
        lines.sort_by_key(|l| l.start_ms);
        for i in 0..lines.len() {
            if lines[i].end_ms <= lines[i].start_ms {
                let next_start = if i + 1 < lines.len() {
                    lines[i + 1].start_ms
                } else {
                    lines[i].start_ms + 5000
                };
                lines[i].end_ms = next_start.max(lines[i].start_ms + 400);
            }
        }
    }

    let sync_type = if has_syllables || type_str == "syllable" {
        "syllable"
    } else if has_line_times || type_str == "line" {
        "line"
    } else {
        "unsynced"
    };

    let plain = if plain_parts.is_empty() {
        None
    } else {
        Some(plain_parts.join("\n"))
    };

    Some((sync_type.to_string(), lines, plain))
}

fn parse_lrc_timestamp(tag: &str) -> Option<u64> {
    let trimmed = tag.trim();
    let (min_str, rest) = trimmed.split_once(':')?;
    let mins: u64 = min_str.trim().parse().ok()?;
    let secs: f64 = rest.trim().parse().ok()?;
    if secs < 0.0 || secs >= 120.0 {
        return None;
    }
    Some(((mins as f64 * 60.0 + secs) * 1000.0).round() as u64)
}

fn parse_enhanced_lrc_words(
    raw_text: &str,
    line_start_ms: u64,
    line_end_ms: u64,
) -> Option<(String, Vec<LyricsSyllable>)> {
    if !raw_text.contains('<') {
        return None;
    }

    let mut words_raw: Vec<(u64, String)> = Vec::new();
    let mut cursor = raw_text;

    while let Some(open_idx) = cursor.find('<') {
        let after_open = &cursor[open_idx + 1..];
        let Some(close_rel) = after_open.find('>') else {
            break;
        };
        let tag = &after_open[..close_rel];
        let Some(ts_ms) = parse_lrc_timestamp(tag) else {
            // Not a word timestamp tag, skip past '>'
            cursor = &after_open[close_rel + 1..];
            continue;
        };

        let after_tag = &after_open[close_rel + 1..];
        let next_open = after_tag.find('<').unwrap_or(after_tag.len());
        let segment = after_tag[..next_open].trim();
        if !segment.is_empty() {
            words_raw.push((ts_ms, segment.to_string()));
        }
        cursor = &after_tag[next_open..];
    }

    if words_raw.is_empty() {
        return None;
    }

    let mut clean_parts: Vec<String> = Vec::with_capacity(words_raw.len());
    let mut words: Vec<LyricsSyllable> = Vec::with_capacity(words_raw.len());

    for i in 0..words_raw.len() {
        let (w_start, ref w_text) = words_raw[i];
        let w_end = if i + 1 < words_raw.len() {
            words_raw[i + 1].0.max(w_start + 80)
        } else {
            line_end_ms.max(w_start.max(line_start_ms) + 250)
        };
        clean_parts.push(w_text.clone());
        words.push(LyricsSyllable {
            text: w_text.clone(),
            start_ms: w_start,
            end_ms: w_end,
            is_part_of_word: Some(false),
        });
    }

    Some((clean_parts.join(" "), words))
}

fn parse_lrc_text(lrc: &str) -> (Vec<LyricsLine>, bool) {
    let mut parsed: Vec<(u64, String)> = Vec::new();
    for raw_line in lrc.lines() {
        let mut cursor = raw_line.trim();
        let mut timestamps: Vec<u64> = Vec::new();
        while cursor.starts_with('[') {
            let Some(close_idx) = cursor.find(']') else {
                break;
            };
            let inside = &cursor[1..close_idx];
            if let Some(ms) = parse_lrc_timestamp(inside) {
                timestamps.push(ms);
                cursor = cursor[close_idx + 1..].trim_start();
            } else {
                // Skip metadata tags like [ar:...], [ti:...]
                cursor = "";
                break;
            }
        }
        let text = cursor.trim().to_string();
        if !timestamps.is_empty() {
            for ts in timestamps {
                parsed.push((ts, text.clone()));
            }
        }
    }

    parsed.sort_by_key(|(ms, _)| *ms);
    let mut lines = Vec::with_capacity(parsed.len());
    let mut has_word_timing = false;

    for i in 0..parsed.len() {
        let (start_ms, ref raw_text) = parsed[i];
        let next_start = if i + 1 < parsed.len() {
            parsed[i + 1].0
        } else {
            start_ms + 5000
        };
        let end_ms = next_start.max(start_ms + 300);

        if let Some((clean_text, words)) = parse_enhanced_lrc_words(raw_text, start_ms, end_ms) {
            has_word_timing = true;
            lines.push(LyricsLine {
                start_ms,
                end_ms,
                text: clean_text,
                words: Some(words),
                is_opposite_aligned: None,
                is_instrumental: None,
            });
        } else {
            let is_inst = raw_text.is_empty();
            lines.push(LyricsLine {
                start_ms,
                end_ms,
                text: if is_inst {
                    "•••".to_string()
                } else {
                    raw_text.clone()
                },
                words: None,
                is_opposite_aligned: None,
                is_instrumental: if is_inst { Some(true) } else { None },
            });
        }
    }
    (lines, has_word_timing)
}

fn build_plain_lines(plain: &str) -> Vec<LyricsLine> {
    plain
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty())
        .map(|l| LyricsLine {
            start_ms: 0,
            end_ms: 0,
            text: l.to_string(),
            words: None,
            is_opposite_aligned: None,
            is_instrumental: None,
        })
        .collect()
}

async fn try_fetch_spicy(
    client: &reqwest::Client,
    api_key: &str,
    track_id: &str,
    duration_ms: u64,
) -> Result<Option<LyricsPayload>, String> {
    let hosts = [
        format!("https://api.spicylyrics.org/v1/lyrics/{track_id}"),
        format!("https://api.syrics.org/v1/lyrics/{track_id}"),
    ];

    let mut last_err: Option<String> = None;
    for url in hosts {
        let resp = client
            .get(&url)
            .header("Authorization", format!("Bearer {}", api_key.trim()))
            .header("User-Agent", "SemrukPlayer/1.5")
            .send()
            .await;

        match resp {
            Ok(r) => {
                let status = r.status();
                if status.as_u16() == 401 || status.as_u16() == 403 {
                    return Err("Spicy Lyrics API anahtarı geçersiz veya yetkisiz.".to_string());
                }
                if status.as_u16() == 404 {
                    return Ok(None);
                }
                if !status.is_success() {
                    last_err = Some(format!("Spicy HTTP {}", status.as_u16()));
                    continue;
                }
                let body = r.text().await.unwrap_or_default();
                let Ok(json_val) = serde_json::from_str::<Value>(&body) else {
                    continue;
                };
                if let Some((sync_type, lines, plain)) = parse_spicy_response(&json_val, duration_ms)
                {
                    return Ok(Some(LyricsPayload {
                        track_id: track_id.to_string(),
                        provider: "spicy".to_string(),
                        sync_type,
                        lines,
                        plain_text: plain,
                        cached: false,
                        error_note: None,
                    }));
                }
            }
            Err(e) => {
                last_err = Some(format!("Spicy bağlantı hatası: {e}"));
            }
        }
    }

    if let Some(err) = last_err {
        return Err(err);
    }
    Ok(None)
}

fn score_lrclib_candidate(item: &Value, target_secs: i64, clean_title: &str) -> i64 {
    let mut score: i64 = 0;
    let has_synced = item
        .get("syncedLyrics")
        .and_then(|v| v.as_str())
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    let has_plain = item
        .get("plainLyrics")
        .and_then(|v| v.as_str())
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);

    if has_synced {
        score += 120;
    } else if has_plain {
        score += 30;
    } else if item
        .get("instrumental")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        score += 20;
    }

    if let Some(dur) = item.get("duration").and_then(|v| v.as_f64()) {
        let diff = (dur.round() as i64 - target_secs).abs();
        if diff <= 3 {
            score += 50;
        } else if diff <= 8 {
            score += 20;
        } else if diff > 20 {
            score -= 35;
        }
    }

    if let Some(name) = item.get("trackName").and_then(|v| v.as_str()) {
        if name.trim().eq_ignore_ascii_case(clean_title) {
            score += 25;
        }
    }

    score
}

fn lrclib_item_to_payload(track_id: &str, item: &Value) -> Option<LyricsPayload> {
    let instrumental = item
        .get("instrumental")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    if instrumental {
        return Some(LyricsPayload {
            track_id: track_id.to_string(),
            provider: "lrclib".to_string(),
            sync_type: "instrumental".to_string(),
            lines: Vec::new(),
            plain_text: None,
            cached: false,
            error_note: None,
        });
    }

    let synced = item
        .get("syncedLyrics")
        .and_then(|v| v.as_str())
        .map(|s| s.trim())
        .filter(|s| !s.is_empty());
    let plain = item
        .get("plainLyrics")
        .and_then(|v| v.as_str())
        .map(|s| s.trim())
        .filter(|s| !s.is_empty());

    if let Some(lrc) = synced {
        let (lines, has_word_timing) = parse_lrc_text(lrc);
        if !lines.is_empty() {
            return Some(LyricsPayload {
                track_id: track_id.to_string(),
                provider: "lrclib".to_string(),
                sync_type: if has_word_timing {
                    "syllable".to_string()
                } else {
                    "line".to_string()
                },
                lines,
                plain_text: plain.map(|p| p.to_string()),
                cached: false,
                error_note: None,
            });
        }
    }

    if let Some(plain_str) = plain {
        let lines = build_plain_lines(plain_str);
        if !lines.is_empty() {
            return Some(LyricsPayload {
                track_id: track_id.to_string(),
                provider: "lrclib".to_string(),
                sync_type: "unsynced".to_string(),
                lines,
                plain_text: Some(plain_str.to_string()),
                cached: false,
                error_note: None,
            });
        }
    }

    None
}

async fn try_fetch_karalyr(
    client: &reqwest::Client,
    track_id: &str,
    title: &str,
    artist: &str,
    album: &str,
    duration_ms: u64,
) -> Option<LyricsPayload> {
    let duration_secs = (duration_ms / 1000).max(1);
    let ua = "SemrukPlayer/2.0 (https://github.com/d0r4nn/semruk-player)";
    let clean_title = clean_track_title(title);
    let p_artist = primary_artist(artist);

    let mut query = vec![
        ("track_name", clean_title),
        ("artist_name", p_artist),
        ("duration", duration_secs.to_string()),
    ];
    if !album.trim().is_empty() {
        query.push(("album_name", album.to_string()));
    }

    let resp = client
        .get("https://karalyr.com/api/get")
        .header("User-Agent", ua)
        .timeout(Duration::from_secs(6))
        .query(&query)
        .send()
        .await
        .ok()?;

    if !resp.status().is_success() {
        return None;
    }

    let body = resp.text().await.ok()?;
    let val = serde_json::from_str::<Value>(&body).ok()?;

    let synced = val
        .get("syncedLyrics")
        .and_then(|v| v.as_str())
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())?;

    let (lines, has_word_timing) = parse_lrc_text(synced);
    if lines.is_empty() {
        return None;
    }

    let has_karalyr_words = has_word_timing
        || val
            .get("karalyr")
            .and_then(|k| k.get("has_word_timing"))
            .and_then(|v| v.as_bool())
            .unwrap_or(false);

    if !has_karalyr_words {
        // Let LRCLIB handle plain line sync unless Karalyr adds word timing
        return None;
    }

    let plain = val
        .get("plainLyrics")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    Some(LyricsPayload {
        track_id: track_id.to_string(),
        provider: "karalyr".to_string(),
        sync_type: "syllable".to_string(),
        lines,
        plain_text: plain,
        cached: false,
        error_note: None,
    })
}

async fn try_fetch_lrclib(
    client: &reqwest::Client,
    track_id: &str,
    title: &str,
    artist: &str,
    album: &str,
    duration_ms: u64,
) -> Option<LyricsPayload> {
    let duration_secs = (duration_ms / 1000).max(1);
    let ua = "SemrukPlayer/1.5 (https://semruk.local)";

    // Attempt 1: Exact metadata get
    let mut query_exact = vec![
        ("track_name", title.to_string()),
        ("artist_name", primary_artist(artist)),
        ("duration", duration_secs.to_string()),
    ];
    if !album.trim().is_empty() {
        query_exact.push(("album_name", album.to_string()));
    }

    if let Ok(resp) = client
        .get("https://lrclib.net/api/get")
        .header("User-Agent", ua)
        .query(&query_exact)
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(body) = resp.text().await {
                if let Ok(val) = serde_json::from_str::<Value>(&body) {
                    if let Some(payload) = lrclib_item_to_payload(track_id, &val) {
                        if payload.sync_type == "line" || payload.sync_type == "instrumental" {
                            return Some(payload);
                        }
                    }
                }
            }
        }
    }

    // Attempt 2: Search endpoint with cleaned title & primary artist
    let clean_title = clean_track_title(title);
    let p_artist = primary_artist(artist);
    if let Ok(resp) = client
        .get("https://lrclib.net/api/search")
        .header("User-Agent", ua)
        .query(&[
            ("track_name", clean_title.clone()),
            ("artist_name", p_artist.clone()),
        ])
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(body) = resp.text().await {
                if let Ok(Value::Array(items)) = serde_json::from_str::<Value>(&body) {
                    let best = items
                        .into_iter()
                        .max_by_key(|item| {
                            score_lrclib_candidate(item, duration_secs as i64, &clean_title)
                        });
                    if let Some(item) = best {
                        if let Some(payload) = lrclib_item_to_payload(track_id, &item) {
                            return Some(payload);
                        }
                    }
                }
            }
        }
    }

    None
}

async fn try_fetch_lyrics_ovh(
    client: &reqwest::Client,
    track_id: &str,
    title: &str,
    artist: &str,
) -> Option<LyricsPayload> {
    let clean_title = clean_track_title(title);
    let p_artist = primary_artist(artist);
    if clean_title.is_empty() || p_artist.is_empty() {
        return None;
    }

    let url = format!(
        "https://api.lyrics.ovh/v1/{}/{}",
        encode_uri_segment(&p_artist),
        encode_uri_segment(&clean_title),
    );

    let resp = client
        .get(&url)
        .timeout(Duration::from_secs(6))
        .send()
        .await
        .ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let body = resp.text().await.ok()?;
    let val = serde_json::from_str::<Value>(&body).ok()?;
    let lyrics_text = val.get("lyrics").and_then(|v| v.as_str())?.trim();
    if lyrics_text.is_empty() {
        return None;
    }
    let lines = build_plain_lines(lyrics_text);
    if lines.is_empty() {
        return None;
    }
    Some(LyricsPayload {
        track_id: track_id.to_string(),
        provider: "lyrics_ovh".to_string(),
        sync_type: "unsynced".to_string(),
        lines,
        plain_text: Some(lyrics_text.to_string()),
        cached: false,
        error_note: None,
    })
}

#[tauri::command]
pub fn lyrics_get_config(app: AppHandle) -> Result<LyricsConfigPublic, String> {
    let cfg = read_config_disk(&app);
    Ok(to_public_config(&cfg))
}

#[tauri::command]
pub fn lyrics_save_config(
    app: AppHandle,
    spicy_api_key: Option<String>,
    clear_key: Option<bool>,
    prefer_spicy: bool,
) -> Result<LyricsConfigPublic, String> {
    let mut cfg = read_config_disk(&app);
    if clear_key.unwrap_or(false) {
        cfg.spicy_api_key.clear();
    } else if let Some(new_key) = spicy_api_key {
        let trimmed = new_key.trim();
        if !trimmed.is_empty() {
            cfg.spicy_api_key = trimmed.to_string();
        }
    }
    cfg.prefer_spicy = prefer_spicy;
    write_config_disk(&app, &cfg)?;
    Ok(to_public_config(&cfg))
}

#[tauri::command]
pub fn lyrics_clear_cache(app: AppHandle) -> Result<usize, String> {
    let dir = cache_dir(&app)?;
    let mut removed = 0usize;
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && fs::remove_file(path).is_ok() {
                removed += 1;
            }
        }
    }
    Ok(removed)
}

#[tauri::command]
pub async fn lyrics_fetch(
    app: AppHandle,
    track_id: String,
    title: String,
    artist: String,
    album: String,
    duration_ms: u64,
    force_refresh: Option<bool>,
) -> Result<LyricsPayload, String> {
    let cfg = read_config_disk(&app);
    let spicy_mode = cfg.prefer_spicy && !cfg.spicy_api_key.trim().is_empty();
    let cache_key = fnv1a_hex(&format!(
        "v2::{track_id}::{}::{}::spicy={spicy_mode}",
        title.to_lowercase(),
        artist.to_lowercase()
    ));

    let dir = cache_dir(&app)?;
    let cache_file = dir.join(format!("{cache_key}.json"));

    if !force_refresh.unwrap_or(false) {
        if let Ok(raw) = fs::read_to_string(&cache_file) {
            if let Ok(mut cached_payload) = serde_json::from_str::<LyricsPayload>(&raw) {
                cached_payload.cached = true;
                return Ok(cached_payload);
            }
        }
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Şarkı sözü HTTP istemcisi başlatılamadı: {e}"))?;

    let mut note: Option<String> = None;

    // 1. Spicy Lyrics (when enabled & API key present & real track ID)
    if spicy_mode && !track_id.trim().is_empty() && !track_id.starts_with("trk-") {
        match try_fetch_spicy(&client, &cfg.spicy_api_key, &track_id, duration_ms).await {
            Ok(Some(payload)) => {
                if let Ok(json_str) = serde_json::to_string(&payload) {
                    let _ = fs::write(&cache_file, json_str);
                }
                return Ok(payload);
            }
            Ok(None) => {}
            Err(err) => {
                note = Some(err);
            }
        }
    }

    // 2. Karalyr (free, keyless word-synced Enhanced LRC)
    if let Some(mut payload) =
        try_fetch_karalyr(&client, &track_id, &title, &artist, &album, duration_ms).await
    {
        if note.is_some() {
            payload.error_note = note;
        }
        if let Ok(json_str) = serde_json::to_string(&payload) {
            let _ = fs::write(&cache_file, json_str);
        }
        return Ok(payload);
    }

    // 3. LRCLIB (free, synced .lrc + plain lyrics)
    if let Some(mut payload) =
        try_fetch_lrclib(&client, &track_id, &title, &artist, &album, duration_ms).await
    {
        if note.is_some() {
            payload.error_note = note;
        }
        if let Ok(json_str) = serde_json::to_string(&payload) {
            let _ = fs::write(&cache_file, json_str);
        }
        return Ok(payload);
    }

    // 3. lyrics.ovh (plain fallback)
    if let Some(mut payload) = try_fetch_lyrics_ovh(&client, &track_id, &title, &artist).await {
        if note.is_some() {
            payload.error_note = note;
        }
        if let Ok(json_str) = serde_json::to_string(&payload) {
            let _ = fs::write(&cache_file, json_str);
        }
        return Ok(payload);
    }

    Ok(LyricsPayload {
        track_id,
        provider: "none".to_string(),
        sync_type: "none".to_string(),
        lines: Vec::new(),
        plain_text: None,
        cached: false,
        error_note: note,
    })
}
