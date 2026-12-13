use std::fs;
use std::path::PathBuf;
use std::time::Duration;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackCredits {
    pub title: String,
    pub artist: String,
    pub album: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub release_date: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    pub producers: Vec<String>,
    pub writers: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub country: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub artist_bio: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub artist_summary_url: Option<String>,
    pub cached: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistLink {
    pub label: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistDossier {
    pub artist_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bio: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wiki_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wiki_image_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub origin: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub active_years: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub artist_type: Option<String>,
    pub links: Vec<ArtistLink>,
    pub cached: bool,
}

fn dossier_cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Uygulama veri dizini alınamadı: {e}"))?;
    let dir = base.join("cache").join("artist_dossier");
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Sanatçı dosya önbellek dizini açılamadı: {e}"))?;
    Ok(dir)
}

fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Uygulama veri dizini alınamadı: {e}"))?;
    let dir = base.join("cache").join("credits");
    fs::create_dir_all(&dir).map_err(|e| format!("Künye önbellek dizini açılamadı: {e}"))?;
    Ok(dir)
}

fn fnv1a_hex(input: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in input.as_bytes() {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

fn clean_title(title: &str) -> String {
    let mut cleaned = title.trim().to_string();
    for marker in [" (feat.", " [feat.", " (ft.", " [ft.", " - Remaster", " (Remaster", " - Live", " (Live"] {
        if let Some(idx) = cleaned.to_lowercase().find(&marker.to_lowercase()) {
            cleaned.truncate(idx);
        }
    }
    cleaned.trim().to_string()
}

fn primary_artist(artist: &str) -> String {
    artist.split(',').next().unwrap_or(artist).trim().to_string()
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

fn push_unique(list: &mut Vec<String>, val: &str) {
    let trimmed = val.trim();
    if trimmed.is_empty() {
        return;
    }
    if !list.iter().any(|existing| existing.eq_ignore_ascii_case(trimmed)) {
        list.push(trimmed.to_string());
    }
}

async fn fetch_musicbrainz_credits(
    client: &reqwest::Client,
    title: &str,
    artist: &str,
) -> (
    Option<String>,
    Option<String>,
    Vec<String>,
    Vec<String>,
    Option<String>,
) {
    let ua = "SemrukPlayer/2.0 (https://github.com/d0r4nn/semruk-player)";
    let query_str = format!(
        "recording:\"{}\" AND artist:\"{}\"",
        clean_title(title),
        primary_artist(artist)
    );

    let Ok(search_resp) = client
        .get("https://musicbrainz.org/ws/2/recording/")
        .header("User-Agent", ua)
        .timeout(Duration::from_secs(7))
        .query(&[
            ("query", query_str.as_str()),
            ("fmt", "json"),
            ("limit", "2"),
        ])
        .send()
        .await
    else {
        return (None, None, Vec::new(), Vec::new(), None);
    };

    if !search_resp.status().is_success() {
        return (None, None, Vec::new(), Vec::new(), None);
    }

    let Ok(body) = search_resp.text().await else {
        return (None, None, Vec::new(), Vec::new(), None);
    };
    let Ok(val) = serde_json::from_str::<Value>(&body) else {
        return (None, None, Vec::new(), Vec::new(), None);
    };

    let Some(first_rec) = val
        .get("recordings")
        .and_then(|r| r.as_array())
        .and_then(|arr| arr.first())
    else {
        return (None, None, Vec::new(), Vec::new(), None);
    };

    let mut release_date = first_rec
        .get("first-release-date")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let mut country: Option<String> = None;
    let mut label: Option<String> = None;
    let mut producers: Vec<String> = Vec::new();
    let mut writers: Vec<String> = Vec::new();

    if let Some(releases) = first_rec.get("releases").and_then(|v| v.as_array()) {
        if let Some(rel) = releases.first() {
            if release_date.is_none() {
                release_date = rel
                    .get("date")
                    .and_then(|v| v.as_str())
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty());
            }
            country = rel
                .get("country")
                .and_then(|v| v.as_str())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
        }
    }

    if let Some(rec_id) = first_rec.get("id").and_then(|v| v.as_str()) {
        let detail_url = format!(
            "https://musicbrainz.org/ws/2/recording/{rec_id}?inc=artist-rels+work-rels+releases+labels&fmt=json"
        );
        if let Ok(det_resp) = client
            .get(&detail_url)
            .header("User-Agent", ua)
            .timeout(Duration::from_secs(7))
            .send()
            .await
        {
            if det_resp.status().is_success() {
                if let Ok(det_body) = det_resp.text().await {
                    if let Ok(det) = serde_json::from_str::<Value>(&det_body) {
                        if let Some(rels) = det.get("relations").and_then(|v| v.as_array()) {
                            for rel in rels {
                                let rel_type = rel
                                    .get("type")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("")
                                    .to_lowercase();
                                if let Some(name) = rel
                                    .get("artist")
                                    .and_then(|a| a.get("name"))
                                    .and_then(|n| n.as_str())
                                {
                                    if matches!(
                                        rel_type.as_str(),
                                        "producer" | "co-producer" | "mix" | "recording" | "mastering"
                                    ) {
                                        push_unique(&mut producers, name);
                                    } else if matches!(
                                        rel_type.as_str(),
                                        "composer" | "lyricist" | "writer" | "arranger"
                                    ) {
                                        push_unique(&mut writers, name);
                                    }
                                }

                                // Check nested work relations if attached
                                if let Some(work_rels) = rel
                                    .get("work")
                                    .and_then(|w| w.get("relations"))
                                    .and_then(|r| r.as_array())
                                {
                                    for wr in work_rels {
                                        let wtype = wr
                                            .get("type")
                                            .and_then(|v| v.as_str())
                                            .unwrap_or("")
                                            .to_lowercase();
                                        if matches!(
                                            wtype.as_str(),
                                            "composer" | "lyricist" | "writer"
                                        ) {
                                            if let Some(wname) = wr
                                                .get("artist")
                                                .and_then(|a| a.get("name"))
                                                .and_then(|n| n.as_str())
                                            {
                                                push_unique(&mut writers, wname);
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        if let Some(rel_arr) = det.get("releases").and_then(|v| v.as_array()) {
                            for rel in rel_arr {
                                if country.is_none() {
                                    country = rel
                                        .get("country")
                                        .and_then(|v| v.as_str())
                                        .map(|s| s.trim().to_string())
                                        .filter(|s| !s.is_empty());
                                }
                                if label.is_none() {
                                    if let Some(li) = rel
                                        .get("label-info")
                                        .and_then(|v| v.as_array())
                                        .and_then(|a| a.first())
                                    {
                                        label = li
                                            .get("label")
                                            .and_then(|l| l.get("name"))
                                            .and_then(|n| n.as_str())
                                            .map(|s| s.trim().to_string())
                                            .filter(|s| !s.is_empty() && s != "[no label]");
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    (release_date, label, producers, writers, country)
}

async fn fetch_wikipedia_artist_bio(
    client: &reqwest::Client,
    artist: &str,
) -> (Option<String>, Option<String>) {
    let p_artist = primary_artist(artist);
    if p_artist.is_empty() {
        return (None, None);
    }

    let encoded = encode_uri_segment(&p_artist);
    let ua = "SemrukPlayer/2.0 (https://github.com/d0r4nn/semruk-player)";

    for host in ["tr.wikipedia.org", "en.wikipedia.org"] {
        let url = format!("https://{host}/api/rest_v1/page/summary/{encoded}");
        let Ok(resp) = client
            .get(&url)
            .header("User-Agent", ua)
            .timeout(Duration::from_secs(5))
            .send()
            .await
        else {
            continue;
        };
        if !resp.status().is_success() {
            continue;
        }
        let Ok(body) = resp.text().await else {
            continue;
        };
        let Ok(val) = serde_json::from_str::<Value>(&body) else {
            continue;
        };

        let page_type = val.get("type").and_then(|v| v.as_str()).unwrap_or("");
        if page_type == "disambiguation" {
            continue;
        }

        let extract = val
            .get("extract")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let page_url = val
            .get("content_urls")
            .and_then(|c| c.get("desktop"))
            .and_then(|d| d.get("page"))
            .and_then(|p| p.as_str())
            .map(|s| s.to_string());

        if extract.is_some() {
            return (extract, page_url);
        }
    }

    (None, None)
}

#[tauri::command]
pub async fn fetch_track_credits(
    app: AppHandle,
    title: String,
    artist: String,
    album: String,
) -> Result<TrackCredits, String> {
    let key = fnv1a_hex(&format!(
        "{}::{}::{}",
        title.to_lowercase(),
        artist.to_lowercase(),
        album.to_lowercase()
    ));
    let dir = cache_dir(&app)?;
    let cache_file = dir.join(format!("{key}.json"));

    if let Ok(raw) = fs::read_to_string(&cache_file) {
        if let Ok(mut cached) = serde_json::from_str::<TrackCredits>(&raw) {
            cached.cached = true;
            return Ok(cached);
        }
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|e| format!("Künye HTTP istemcisi başlatılamadı: {e}"))?;

    let c_mb = client.clone();
    let t_mb = title.clone();
    let a_mb = artist.clone();
    let mb_handle = tokio::spawn(async move {
        fetch_musicbrainz_credits(&c_mb, &t_mb, &a_mb).await
    });

    let c_wiki = client.clone();
    let a_wiki = artist.clone();
    let wiki_handle = tokio::spawn(async move {
        fetch_wikipedia_artist_bio(&c_wiki, &a_wiki).await
    });

    let (release_date, label, producers, writers, country) = mb_handle
        .await
        .unwrap_or((None, None, Vec::new(), Vec::new(), None));
    let (artist_bio, artist_summary_url) = wiki_handle.await.unwrap_or((None, None));

    let credits = TrackCredits {
        title,
        artist,
        album,
        release_date,
        label,
        producers,
        writers,
        country,
        artist_bio,
        artist_summary_url,
        cached: false,
    };

    if credits.release_date.is_some()
        || credits.label.is_some()
        || !credits.producers.is_empty()
        || !credits.writers.is_empty()
        || credits.artist_bio.is_some()
    {
        if let Ok(serialized) = serde_json::to_string(&credits) {
            let _ = fs::write(&cache_file, serialized);
        }
    }

    Ok(credits)
}

fn is_music_article(description: Option<&str>, extract: Option<&str>) -> bool {
    let combined = format!(
        "{} {}",
        description.unwrap_or(""),
        extract.unwrap_or("")
    )
    .to_lowercase();
    if combined.trim().is_empty() {
        return false;
    }

    const MUSIC_TERMS: &[&str] = &[
        "müzisyen",
        "şarkıcı",
        "rapçi",
        "hip hop",
        "hip-hop",
        "albüm",
        "şarkı",
        "müzik",
        "besteci",
        "prodüktör",
        "söz yazarı",
        "müzik grubu",
        "orkestra",
        "vokalist",
        "diskografi",
        "discography",
        "musician",
        "singer",
        "rapper",
        "songwriter",
        "record producer",
        "music artist",
        "vocalist",
        "composer",
        "band",
        "album",
        "dj",
        "turkish rap",
        "trap",
    ];

    MUSIC_TERMS.iter().any(|term| combined.contains(term))
}

async fn fetch_wiki_summary_by_title(
    client: &reqwest::Client,
    host: &str,
    title: &str,
) -> Option<(Option<String>, Option<String>, Option<String>, Option<String>)> {
    let normalized = title.trim().replace(' ', "_");
    if normalized.is_empty() {
        return None;
    }
    let encoded = encode_uri_segment(&normalized);
    let ua = "SemrukPlayer/2.0 (https://github.com/d0r4nn/semruk-player)";
    let url = format!("https://{host}/api/rest_v1/page/summary/{encoded}");

    let resp = client
        .get(&url)
        .header("User-Agent", ua)
        .timeout(Duration::from_secs(6))
        .send()
        .await
        .ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let body = resp.text().await.ok()?;
    let val = serde_json::from_str::<Value>(&body).ok()?;

    let page_type = val.get("type").and_then(|v| v.as_str()).unwrap_or("");
    if page_type == "disambiguation" {
        return None;
    }

    let extract = val
        .get("extract")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let description = val
        .get("description")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let page_url = val
        .get("content_urls")
        .and_then(|c| c.get("desktop"))
        .and_then(|d| d.get("page"))
        .and_then(|p| p.as_str())
        .map(|s| s.to_string());
    let image_url = val
        .get("originalimage")
        .and_then(|i| i.get("source"))
        .and_then(|s| s.as_str())
        .or_else(|| {
            val.get("thumbnail")
                .and_then(|i| i.get("source"))
                .and_then(|s| s.as_str())
        })
        .map(|s| s.to_string());

    if extract.is_some() || description.is_some() {
        Some((extract, description, page_url, image_url))
    } else {
        None
    }
}

async fn search_wiki_music_titles(
    client: &reqwest::Client,
    host: &str,
    artist: &str,
    is_tr: bool,
) -> Vec<String> {
    let ua = "SemrukPlayer/2.0 (https://github.com/d0r4nn/semruk-player)";
    let srsearch = if is_tr {
        format!("\"{artist}\" (rapçi OR müzisyen OR şarkıcı OR müzik OR albüm)")
    } else {
        format!("\"{artist}\" (rapper OR musician OR singer OR band OR album)")
    };

    let url = format!("https://{host}/w/api.php");
    let Ok(resp) = client
        .get(&url)
        .header("User-Agent", ua)
        .timeout(Duration::from_secs(6))
        .query(&[
            ("action", "query"),
            ("list", "search"),
            ("srsearch", srsearch.as_str()),
            ("format", "json"),
            ("srlimit", "5"),
        ])
        .send()
        .await
    else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return Vec::new();
    }
    let Ok(body) = resp.text().await else {
        return Vec::new();
    };
    let Ok(val) = serde_json::from_str::<Value>(&body) else {
        return Vec::new();
    };

    let artist_lower = artist.to_lowercase();
    let mut out = Vec::new();
    if let Some(items) = val
        .get("query")
        .and_then(|q| q.get("search"))
        .and_then(|s| s.as_array())
    {
        for item in items {
            if let Some(t) = item.get("title").and_then(|v| v.as_str()) {
                let trimmed = t.trim();
                let t_lower = trimmed.to_lowercase();
                if t_lower == artist_lower
                    || t_lower.starts_with(&format!("{artist_lower} ("))
                    || t_lower.contains(&artist_lower)
                {
                    out.push(trimmed.to_string());
                }
            }
        }
    }
    out
}

async fn fetch_wikipedia_from_url(
    client: &reqwest::Client,
    wiki_url: &str,
) -> Option<(Option<String>, Option<String>, Option<String>, Option<String>)> {
    let lower = wiki_url.to_lowercase();
    let host = if lower.contains("tr.wikipedia.org") {
        "tr.wikipedia.org"
    } else if lower.contains("en.wikipedia.org") {
        "en.wikipedia.org"
    } else {
        return None;
    };
    let idx = wiki_url.find("/wiki/")?;
    let slug = &wiki_url[idx + 6..];
    let title = slug
        .split('#')
        .next()
        .unwrap_or(slug)
        .split('?')
        .next()
        .unwrap_or(slug);
    if title.is_empty() {
        return None;
    }
    let hit = fetch_wiki_summary_by_title(client, host, title).await?;
    if is_music_article(hit.1.as_deref(), hit.0.as_deref()) {
        Some(hit)
    } else {
        None
    }
}

async fn fetch_wikipedia_artist_full(
    client: &reqwest::Client,
    artist: &str,
) -> (Option<String>, Option<String>, Option<String>, Option<String>) {
    let p_artist = primary_artist(artist);
    if p_artist.is_empty() {
        return (None, None, None, None);
    }

    let tr_candidates = [
        format!("{p_artist} (rapçi)"),
        format!("{p_artist} (müzisyen)"),
        format!("{p_artist} (şarkıcı)"),
        format!("{p_artist} (müzik grubu)"),
        format!("{p_artist} (sanatçı)"),
    ];
    let en_candidates = [
        format!("{p_artist} (rapper)"),
        format!("{p_artist} (musician)"),
        format!("{p_artist} (singer)"),
        format!("{p_artist} (band)"),
    ];

    for (host, is_tr) in [("tr.wikipedia.org", true), ("en.wikipedia.org", false)] {
        let exact_titles = if is_tr {
            &tr_candidates[..]
        } else {
            &en_candidates[..]
        };

        for cand in exact_titles {
            if let Some(hit) = fetch_wiki_summary_by_title(client, host, cand).await {
                if is_music_article(hit.1.as_deref(), hit.0.as_deref()) {
                    return hit;
                }
            }
        }

        let searched = search_wiki_music_titles(client, host, &p_artist, is_tr).await;
        for cand in searched {
            if let Some(hit) = fetch_wiki_summary_by_title(client, host, &cand).await {
                if is_music_article(hit.1.as_deref(), hit.0.as_deref()) {
                    return hit;
                }
            }
        }

        if let Some(hit) = fetch_wiki_summary_by_title(client, host, &p_artist).await {
            if is_music_article(hit.1.as_deref(), hit.0.as_deref()) {
                return hit;
            }
        }
    }

    (None, None, None, None)
}

fn classify_artist_link(url: &str, rel_type: &str) -> Option<&'static str> {
    let lower = url.to_lowercase();
    if lower.contains("instagram.com") {
        Some("Instagram")
    } else if lower.contains("youtube.com") || lower.contains("youtu.be") {
        Some("YouTube")
    } else if lower.contains("discogs.com") {
        Some("Discogs")
    } else if lower.contains("bandcamp.com") {
        Some("Bandcamp")
    } else if lower.contains("soundcloud.com") {
        Some("SoundCloud")
    } else if rel_type == "official homepage" {
        Some("Resmi Site")
    } else {
        None
    }
}

async fn fetch_musicbrainz_artist_profile(
    client: &reqwest::Client,
    artist: &str,
) -> (Option<String>, Option<String>, Option<String>, Vec<ArtistLink>, Option<String>) {
    let p_artist = primary_artist(artist);
    if p_artist.is_empty() {
        return (None, None, None, Vec::new(), None);
    }

    let ua = "SemrukPlayer/2.0 (https://github.com/d0r4nn/semruk-player)";
    let query_str = format!("artist:\"{}\"", p_artist);

    let Ok(search_resp) = client
        .get("https://musicbrainz.org/ws/2/artist/")
        .header("User-Agent", ua)
        .timeout(Duration::from_secs(7))
        .query(&[
            ("query", query_str.as_str()),
            ("fmt", "json"),
            ("limit", "5"),
        ])
        .send()
        .await
    else {
        return (None, None, None, Vec::new(), None);
    };

    if !search_resp.status().is_success() {
        return (None, None, None, Vec::new(), None);
    }

    let Ok(body) = search_resp.text().await else {
        return (None, None, None, Vec::new(), None);
    };
    let Ok(val) = serde_json::from_str::<Value>(&body) else {
        return (None, None, None, Vec::new(), None);
    };

    let Some(arr) = val.get("artists").and_then(|a| a.as_array()) else {
        return (None, None, None, Vec::new(), None);
    };
    let p_lower = p_artist.to_lowercase();
    let first = arr
        .iter()
        .find(|item| {
            let exact = item
                .get("name")
                .and_then(|n| n.as_str())
                .map(|n| n.trim().to_lowercase() == p_lower)
                .unwrap_or(false);
            let has_type = item.get("type").and_then(|v| v.as_str()).is_some();
            exact && has_type
        })
        .or_else(|| arr.iter().find(|item| item.get("type").is_some()))
        .or_else(|| arr.first());

    let Some(first) = first else {
        return (None, None, None, Vec::new(), None);
    };

    let artist_type = first
        .get("type")
        .and_then(|v| v.as_str())
        .map(|raw| match raw {
            "Person" => "Solo Sanatçı".to_string(),
            "Group" => "Müzik Grubu".to_string(),
            "Orchestra" => "Orkestra".to_string(),
            "Choir" => "Koro".to_string(),
            other => other.to_string(),
        });

    let begin_area = first
        .get("begin-area")
        .and_then(|a| a.get("name"))
        .and_then(|n| n.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let area = first
        .get("area")
        .and_then(|a| a.get("name"))
        .and_then(|n| n.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let origin = match (begin_area, area) {
        (Some(b), Some(a)) if !b.eq_ignore_ascii_case(&a) => Some(format!("{b}, {a}")),
        (Some(b), _) => Some(b),
        (None, Some(a)) => Some(a),
        (None, None) => None,
    };

    let active_years = first.get("life-span").and_then(|ls| {
        let begin = ls
            .get("begin")
            .and_then(|v| v.as_str())
            .and_then(|s| s.get(..4))
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let end = ls
            .get("end")
            .and_then(|v| v.as_str())
            .and_then(|s| s.get(..4))
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let ended = ls.get("ended").and_then(|v| v.as_bool()).unwrap_or(false);

        match (begin, end, ended) {
            (Some(b), Some(e), _) => Some(format!("{b} – {e}")),
            (Some(b), None, false) => Some(format!("{b} – Günümüz")),
            (Some(b), None, true) => Some(b),
            _ => None,
        }
    });

    let mut links: Vec<ArtistLink> = Vec::new();
    let mut mb_wiki_url: Option<String> = None;
    if let Some(mbid) = first.get("id").and_then(|v| v.as_str()) {
        let rel_url = format!("https://musicbrainz.org/ws/2/artist/{mbid}?inc=url-rels&fmt=json");
        if let Ok(rel_resp) = client
            .get(&rel_url)
            .header("User-Agent", ua)
            .timeout(Duration::from_secs(7))
            .send()
            .await
        {
            if rel_resp.status().is_success() {
                if let Ok(rel_body) = rel_resp.text().await {
                    if let Ok(rel_val) = serde_json::from_str::<Value>(&rel_body) {
                        if let Some(rels) = rel_val.get("relations").and_then(|r| r.as_array()) {
                            for rel in rels {
                                let rel_type = rel
                                    .get("type")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("")
                                    .to_lowercase();
                                let Some(url) = rel
                                    .get("url")
                                    .and_then(|u| u.get("resource"))
                                    .and_then(|s| s.as_str())
                                else {
                                    continue;
                                };
                                if mb_wiki_url.is_none()
                                    && (rel_type == "wikipedia" || url.contains("wikipedia.org/wiki/"))
                                {
                                    mb_wiki_url = Some(url.to_string());
                                }
                                if links.len() < 5 {
                                    if let Some(label) = classify_artist_link(url, &rel_type) {
                                        if !links.iter().any(|l| l.label == label) {
                                            links.push(ArtistLink {
                                                label: label.to_string(),
                                                url: url.to_string(),
                                            });
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    (origin, active_years, artist_type, links, mb_wiki_url)
}

#[tauri::command]
pub async fn fetch_artist_dossier(
    app: AppHandle,
    artist_name: String,
) -> Result<ArtistDossier, String> {
    let trimmed = artist_name.trim().to_string();
    let key = fnv1a_hex(&format!("v2::{}", primary_artist(&trimmed).to_lowercase()));
    let dir = dossier_cache_dir(&app)?;
    let cache_file = dir.join(format!("{key}.json"));

    if let Ok(raw) = fs::read_to_string(&cache_file) {
        if let Ok(mut cached) = serde_json::from_str::<ArtistDossier>(&raw) {
            cached.cached = true;
            return Ok(cached);
        }
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|e| format!("Sanatçı dosya HTTP istemcisi başlatılamadı: {e}"))?;

    let c_wiki = client.clone();
    let a_wiki = trimmed.clone();
    let wiki_handle = tokio::spawn(async move {
        fetch_wikipedia_artist_full(&c_wiki, &a_wiki).await
    });

    let c_mb = client.clone();
    let a_mb = trimmed.clone();
    let mb_handle = tokio::spawn(async move {
        fetch_musicbrainz_artist_profile(&c_mb, &a_mb).await
    });

    let (mut bio, mut description, mut wiki_url, mut wiki_image_url) = wiki_handle
        .await
        .unwrap_or((None, None, None, None));
    let (origin, active_years, artist_type, links, mb_wiki_url) = mb_handle
        .await
        .unwrap_or((None, None, None, Vec::new(), None));

    if bio.is_none() {
        if let Some(mb_w) = mb_wiki_url {
            if let Some(hit) = fetch_wikipedia_from_url(&client, &mb_w).await {
                bio = hit.0;
                description = hit.1;
                wiki_url = hit.2;
                wiki_image_url = hit.3;
            }
        }
    }

    let dossier = ArtistDossier {
        artist_name: trimmed,
        bio,
        description,
        wiki_url,
        wiki_image_url,
        origin,
        active_years,
        artist_type,
        links,
        cached: false,
    };

    if dossier.bio.is_some()
        || dossier.origin.is_some()
        || dossier.active_years.is_some()
        || !dossier.links.is_empty()
    {
        if let Ok(serialized) = serde_json::to_string(&dossier) {
            let _ = fs::write(&cache_file, serialized);
        }
    }

    Ok(dossier)
}
