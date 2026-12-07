/*
 * Nuvio Local Scraper: VixSrc
 * Supports TMDB movie IDs and TV episode IDs.
 *
 * Uses Promise chains for compatibility with Nuvio's JavaScript sandbox.
 * This provider only reads the site's public embed/player responses; it does
 * not attempt to defeat CAPTCHA, anti-bot challenges, DRM, or access controls.
 */

var VIXSRC_ORIGIN = "https://vixsrc.to";

var VIXSRC_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept": "text/html,application/json,application/xhtml+xml,*/*",
  "Referer": VIXSRC_ORIGIN + "/",
  "Origin": VIXSRC_ORIGIN
};

function logError(message, error) {
  try {
    console.error("[Nuvio-VixSrc] " + message, error || "");
  } catch (_) {}
}

function buildPagePath(tmdbId, mediaType, season, episode) {
  var id = String(tmdbId || "").trim();
  if (!/^\d+$/.test(id)) {
    throw new Error("Invalid TMDB ID");
  }

  if (mediaType === "tv" || mediaType === "series") {
    var s = Number(season);
    var e = Number(episode);
    if (!s || !e || s < 1 || e < 1) {
      throw new Error("TV requires a valid season and episode number");
    }
    return "/tv/" + id + "/" + s + "/" + e;
  }

  return "/movie/" + id;
}

function requestText(url) {
  return fetch(url, { method: "GET", headers: VIXSRC_HEADERS })
    .then(function (response) {
      if (!response || !response.ok) {
        throw new Error("HTTP " + (response ? response.status : "unknown") + " for " + url);
      }
      return response.text();
    });
}

function resolveEmbedUrl(pagePath) {
  var apiPath = pagePath.replace(/^\/movie\//, "/api/movie/")
                        .replace(/^\/tv\//, "/api/tv/");

  return requestText(VIXSRC_ORIGIN + apiPath)
    .then(function (body) {
      var data;
      try {
        data = JSON.parse(body);
      } catch (_) {
        return VIXSRC_ORIGIN + pagePath;
      }

      if (data && typeof data.src === "string" && data.src.length) {
        if (/^https?:\/\//i.test(data.src)) return data.src;
        return VIXSRC_ORIGIN + (data.src.charAt(0) === "/" ? data.src : "/" + data.src);
      }

      return VIXSRC_ORIGIN + pagePath;
    })
    .catch(function () {
      // The public embed URL is the documented fallback when the API route
      // is unavailable or returns a non-JSON response.
      return VIXSRC_ORIGIN + pagePath;
    });
}

function extractMasterPlaylist(html) {
  if (!html || typeof html !== "string") return null;

  var marker = html.indexOf("window.masterPlaylist");
  if (marker !== -1) {
    var block = html.substring(marker, marker + 5000);

    var tokenMatch = block.match(/["']?token["']?\s*:\s*["']([^"']+)["']/i);
    var expiresMatch = block.match(/["']?expires["']?\s*:\s*["']?(\d+)["']?/i);
    var urlMatch = block.match(/["']?url["']?\s*:\s*["']([^"']+)["']/i);

    if (tokenMatch && expiresMatch && urlMatch) {
      var playlist = urlMatch[1];
      if (playlist.charAt(0) === "/") playlist = VIXSRC_ORIGIN + playlist;

      var expiry = Number(expiresMatch[1]);
      if (expiry && expiry < 1000000000000) expiry = expiry * 1000;

      if (expiry && expiry <= Date.now()) {
        throw new Error("VixSrc returned an expired playlist token");
      }

      return {
        url: playlist,
        token: tokenMatch[1],
        expires: expiresMatch[1]
      };
    }
  }

  // Some page versions may expose a complete HLS URL directly.
  var directMatch = html.match(/https?:\\?\/\\?\/[^"'\\\s<>]+\.m3u8(?:\?[^"'\\\s<>]*)?/i);
  if (directMatch) {
    return { directUrl: directMatch[0].replace(/\\\//g, "/").replace(/&amp;/g, "&") };
  }

  return null;
}

function makePlaylistUrl(info) {
  if (info.directUrl) return info.directUrl;

  var separator = info.url.indexOf("?") === -1 ? "?" : "&";
  return info.url + separator +
    "token=" + encodeURIComponent(info.token) +
    "&expires=" + encodeURIComponent(info.expires) +
    "&h=1";
}

function getStreams(tmdbId, mediaType, season, episode) {
  var pagePath;

  try {
    pagePath = buildPagePath(tmdbId, mediaType, season, episode);
  } catch (error) {
    logError("Invalid input", error);
    return Promise.resolve([]);
  }

  return resolveEmbedUrl(pagePath)
    .then(function (embedUrl) {
      return requestText(embedUrl).then(function (html) {
        if (/Just a moment|cf-browser-verification|Attention Required|__cf_chl/i.test(html)) {
          throw new Error("VixSrc returned an anti-bot challenge page");
        }

        var info = extractMasterPlaylist(html);
        if (!info) {
          throw new Error("Could not find a master HLS playlist in the VixSrc page");
        }

        return [{
          name: "VixSrc",
          title: "VixSrc - Auto (HLS)",
          url: makePlaylistUrl(info),
          quality: "Auto",
          format: "m3u8",
          headers: VIXSRC_HEADERS
        }];
      });
    })
    .catch(function (error) {
      logError("Stream extraction failed", error);
      return [];
    });
}

module.exports = {
  getStreams: getStreams
};
