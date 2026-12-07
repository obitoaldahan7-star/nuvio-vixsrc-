
/*
 * CVN-VixSrc - Nuvio Provider
 * Supports TMDB movie IDs and TV episode IDs.
 */

var BASE_URL = "https://vixsrc.to";

var HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,*/*",
  "Accept-Language": "en-US,en;q=0.9",
  "Referer": BASE_URL + "/"
};

function logError(message, error) {
  try {
    console.error("[CVN-VixSrc] " + message, error || "");
  } catch (_) {}
}

function buildPageUrl(id, type, season, episode) {
  id = String(id || "").trim();

  if (!/^\d+$/.test(id)) {
    throw new Error("Invalid TMDB ID");
  }

  if (type === "tv" || type === "series") {
    var s = Number(season);
    var e = Number(episode);

    if (s < 1 || e < 1) {
      throw new Error("Invalid season or episode");
    }

    return BASE_URL + "/tv/" + id + "/" + s + "/" + e;
  }

  return BASE_URL + "/movie/" + id;
}

function requestPage(url) {
  return fetch(url, {
    method: "GET",
    headers: HEADERS
  }).then(function (response) {
    if (!response || !response.ok) {
      throw new Error("HTTP " + (response ? response.status : "unknown"));
    }

    return response.text();
  });
}

function extractPlaylist(html) {
  if (!html || typeof html !== "string") {
    return null;
  }

  var marker = html.indexOf("window.masterPlaylist");

  if (marker !== -1) {
    var block = html.substring(marker, marker + 12000);

    var urlMatch = block.match(/url\s*:\s*["']([^"']+)["']/i);
    var tokenMatch = block.match(/["']?token["']?\s*:\s*["']([^"']+)["']/i);
    var expiresMatch = block.match(/["']?expires["']?\s*:\s*["']?(\d+)["']?/i);

    if (urlMatch && tokenMatch && expiresMatch) {
      var playlist = urlMatch[1];

      if (playlist.charAt(0) === "/") {
        playlist = BASE_URL + playlist;
      }

      var expiry = Number(expiresMatch[1]);

      if (expiry && expiry < 1000000000000) {
        expiry = expiry * 1000;
      }

      if (expiry && expiry <= Date.now()) {
        throw new Error("Playlist token expired");
      }

      var separator = playlist.indexOf("?") === -1 ? "?" : "&";

      return playlist + separator +
        "token=" + encodeURIComponent(tokenMatch[1]) +
        "&expires=" + encodeURIComponent(expiresMatch[1]) +
        "&h=1&lang=en";
    }
  }

  var directMatch = html.match(
    /https?:\/\/[^"'\\\s<>]+\.m3u8(?:\?[^"'\\\s<>]*)?/i
  );

  if (directMatch) {
    return directMatch[0].replace(/&amp;/g, "&");
  }

  return null;
}

function getStreams(tmdbId, mediaType, season, episode) {
  var pageUrl;

  try {
    pageUrl = buildPageUrl(
      tmdbId,
      mediaType,
      season,
      episode
    );
  } catch (error) {
    logError("Invalid input", error);
    return Promise.resolve([]);
  }

  console.log("[CVN-VixSrc] Opening: " + pageUrl);

  return requestPage(pageUrl)
    .then(function (html) {
      if (/Just a moment|cf-browser-verification|Attention Required|__cf_chl/i.test(html)) {
        throw new Error("VixSrc anti-bot challenge");
      }

      var playlistUrl = extractPlaylist(html);

      if (!playlistUrl) {
        throw new Error("No HLS playlist found in page");
      }

      console.log("[CVN-VixSrc] Playlist found");

      return [{
        name: "CVN-VixSrc",
        title: "CVN-VixSrc - Auto",
        url: playlistUrl,
        quality: "Auto",
        format: "m3u8",
        headers: HEADERS
      }];
    })
    .catch(function (error) {
      logError("Stream extraction failed", error);
      return [];
    });
}

module.exports = {
  getStreams: getStreams
};
