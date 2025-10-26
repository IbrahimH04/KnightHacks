document.addEventListener('DOMContentLoaded', () => {
    // Wait until the entire HTML document is fully loaded before running the script.

    // ===============================================
    // --- AUDIO CONTROLS ---
    // ===============================================

    const audioEl = document.getElementById('bg-audio'); // Get the background audio element.
    const muteBtn = document.getElementById('mute-btn'); // Get the mute/unmute button element.

    // This attempts to play the muted audio.
    // Modern browsers require 'autoplay' to be 'muted'.
    audioEl.play().catch(error => {
        // If autoplay is blocked (common for unmuted audio), log a warning.
        console.warn("Autoplay was blocked by the browser. Audio will start on first user click.");
    });

    muteBtn.addEventListener('click', () => {
        // Add a click listener to the mute button.

        // If audio was blocked, this first click will start it.
        if (audioEl.paused) {
            audioEl.play();
        }

        // Toggle the 'muted' property (true becomes false, false becomes true).
        audioEl.muted = !audioEl.muted;

        // Update the button icon based on the new muted state.
        muteBtn.textContent = audioEl.muted ? '🔇' : '🔊';
    });


    // ===============================================
    // --- KNOWLEDGE FEED (WIKIPEDIA) ---
    // ===============================================

    const messageQueue = []; // Array to buffer incoming messages from the stream.
    const wikiFeed = document.getElementById('wiki-feed'); // The container where messages are displayed.
    const queueCounter = document.getElementById('queue-counter'); // Element to show the queue size.
    const speedSlider = document.getElementById('speed-slider'); // Input slider to control display speed.
    const speedValue = document.getElementById('speed-value'); // Element to display the current speed value.
    const langFilter = document.getElementById('lang-filter'); // Dropdown to filter by server language.

    speedSlider.addEventListener('input', (event) => {
        // Update the displayed speed value as the slider is dragged.
        let newSpeed = parseFloat(event.target.value).toFixed(1);
        speedValue.textContent = newSpeed;
    });

    console.log("Connecting to Wikipedia EventStream...");
    // Open a persistent connection to the Wikimedia real-time recent changes stream (Server-Sent Events).
    const wikiStream = new EventSource("https://stream.wikimedia.org/v2/stream/recentchange");

    wikiStream.onmessage = (event) => {
        // Handler for every new message received from the server.
        const eventData = JSON.parse(event.data); // Parse the JSON data from the event.
        messageQueue.push(eventData); // Add the new event to the queue.
    };

    function displayLoop() {
        // The main function to process the queue and update the display.
        queueCounter.textContent = `(${messageQueue.length} in queue)`; // Update the queue length display.
        const currentFilter = langFilter.value; // Get the currently selected language filter.
        let messageFound = false;

        while (messageQueue.length > 0) {
            // Loop through the queue until a displayable message is found or the queue is empty.
            const nextEventLang = messageQueue[0].server_name || "meta.wikimedia.org";
            
            // Check if the message matches the current language filter.
            if (currentFilter === "all" || nextEventLang === currentFilter) {
                const eventData = messageQueue.shift(); // Get and remove the first item from the queue.
                const type = eventData.type;
                const title = eventData.title || "(No Title)";
                const user = eventData.user || "System";
                const summary = eventData.comment || type;
                const lang = eventData.server_name || "meta.wikimedia.org";

                // Create a new paragraph element to hold the log entry.
                const newLog = document.createElement('p');
                newLog.innerHTML = `
                    <strong>[${lang}]</strong>
                    <em>${user}</em>
                    performed '${summary}'
                    on <strong>${title}</strong>
                `;

                wikiFeed.prepend(newLog); // Add the new log entry to the top of the feed.
                messageFound = true;
                break; // Stop after displaying one message to control the speed.
            } else {
                messageQueue.shift(); // If it doesn't match the filter, discard it.
            }
        }
        
        // Get the current speed from the slider and convert it to milliseconds.
        let currentSpeed = parseFloat(speedSlider.value) * 1000;
        // Schedule the next execution of displayLoop.
        setTimeout(displayLoop, currentSpeed);
    }

    displayLoop(); // Start the message display loop.

    wikiStream.onerror = (error) => {
        // Handle EventSource connection errors.
        console.error("EventStream failed:", error);
        if (wikiFeed.childElementCount === 0) {
            wikiFeed.innerHTML = "<p style='color: red;'>Error: Could not connect to Wikipedia stream. Check console.</p>";
        }
        wikiStream.close(); // Close the connection attempt.
    };

    // ===============================================
    // --- CREATIVITY FEED (WIKIMEDIA COMMONS) ---
    // ===============================================

    const photoImg = document.getElementById('photo-feed-img'); // Image element for the photo feed.
    const photoCaption = document.getElementById('photo-feed-caption'); // Caption element for photo details.
    const PHOTO_UPDATE_SPEED = 15000; // 15 seconds update interval.

    function fetchNewPhoto() {
        console.log("Fetching new Wikimedia image with location...");
        // API URL to get a random file (namespace 6) with image info and coordinates.
        const WIKI_URL = "https://commons.wikimedia.org/w/api.php?action=query&generator=random&grnnamespace=6&grnlimit=1&prop=imageinfo|coordinates&iiprop=url|user|comment&format=json&origin=*";

        fetch(WIKI_URL)
            .then(res => res.json())
            .then(data => {
                const pages = data.query.pages;
                const randomPageId = Object.keys(pages)[0];
                const pageData = pages[randomPageId];

                if (pageData.imageinfo && pageData.imageinfo[0]) {
                    const imageData = pageData.imageinfo[0];
                    const newImgSrc = imageData.url;
                    const user = imageData.user;
                    // Clean up the title string.
                    const title = pageData.title.replace("File:", "").replace(/\.(jpg|jpeg|png|gif)$/i, '');
                    let locationHTML = "<em>Location unknown</em>";
                    
                    // Check if coordinate data exists.
                    if (pageData.coordinates && pageData.coordinates[0]) {
                        const coords = pageData.coordinates[0];
                        const lat = parseFloat(coords.lat).toFixed(4);
                        const lon = parseFloat(coords.lon).toFixed(4);
                        locationHTML = `<em>(Lat: ${lat}, Lon: ${lon})</em>`;
                    }
                    
                    photoImg.src = newImgSrc; // Set the new image source.
                    // Update the caption with title, user, and location.
                    photoCaption.innerHTML = `"${title}" by ${user} <span class="photo-location">${locationHTML}</span>`;
                    console.log("Successfully loaded image:", newImgSrc);
                } else {
                    // If the random file was not a valid image (e.g., a template), retry.
                    console.warn("Random file was not an image. Retrying...");
                    fetchNewPhoto();
                }
            })
            .catch(err => {
                console.error("Wikimedia Commons fetch failed:", err);
                photoCaption.textContent = "Error loading image from Commons.";
                setTimeout(fetchNewPhoto, 2000); // Retry fetching after a brief delay.
            });
    }

    // Set an interval to fetch a new photo periodically.
    setInterval(fetchNewPhoto, PHOTO_UPDATE_SPEED);
    fetchNewPhoto(); // Load the first photo immediately.


    // ===============================================
    // --- MOVEMENT FEED (FLIGHT MAP) ---
    // ===============================================

    console.log("Initializing flight map...");
    const flightFeedPanel = document.getElementById('flight-feed'); // Panel for text flight logs.
    const flightCounter = document.getElementById('flight-counter'); // Element to show the flight count.
    const FLIGHT_UPDATE_SPEED = 90000; // 90 seconds update interval.
    const MAX_FLIGHTS_TO_SHOW = 80; // Limit the number of flights plotted for performance.

    // --- Initialize Leaflet map ---
    // Create and set the initial view of the map.
    const map = L.map('flight-map').setView([20, 0], 2);
    // Add a tile layer (visual style) to the map.
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 10
    }).addTo(map);

    // Create a layer group to easily manage flight markers.
    const flightLayer = L.layerGroup().addTo(map);

    // Custom DivIcon for the airplane emoji marker.
    const planeIcon = L.divIcon({
        html: '✈️',
        className: 'flight-icon',
        iconSize: [20, 20]
    });

    function fetchNewFlights() {
        console.log("Fetching live flight data...");
        const OPENSKY_URL = "https://opensky-network.org/api/states/all";
        
        // Using a CORS proxy (allorigins.win) to bypass browser cross-origin security restrictions.
        const PROXY_URL = "https://api.allorigins.win/get?url=" + encodeURIComponent(OPENSKY_URL);

        fetch(PROXY_URL)
            .then(res => {
                if (!res.ok) { // Always check for bad HTTP responses
                    throw new Error(`Proxy request failed: ${res.status}`);
                }
                return res.json();
            })
            .then(proxyData => { 
                // The proxy wraps the real JSON in a 'contents' string, so we must parse it again.
                let data;
                try {
                    data = JSON.parse(proxyData.contents);
                } catch (err) {
                    console.error("JSON parse failed (proxy may be down or response is bad):", err);
                    flightFeedPanel.innerHTML = "<p style='color:red;'>Error: Could not parse flight data.</p>";
                    return;
                }

                if (!data.states || !Array.isArray(data.states)) {
                    console.warn("No valid flight data returned:", data);
                    flightFeedPanel.innerHTML = "<p>No flight data currently available.</p>";
                    flightCounter.textContent = "(0 flights)";
                    return;
                }

                flightLayer.clearLayers(); // Remove all old markers from the map.
                flightFeedPanel.innerHTML = ""; // Clear the text log panel.
                let flightsOnMap = 0;

                // Loop through the received flight states, respecting the MAX_FLIGHTS_TO_SHOW limit.
                for (let i = 0; i < data.states.length && flightsOnMap < MAX_FLIGHTS_TO_SHOW; i++) {
                    const s = data.states[i];
                    // s[1]: callsign, s[2]: origin country, s[5]: longitude, s[6]: latitude, s[7]: altitude (m), s[8]: onGround flag
                    const callsign = (s[1] || "").trim();
                    const originCountry = s[2];
                    const lon = s[5];
                    const lat = s[6];
                    // Convert altitude from meters to feet and round down.
                    const altitude = Math.floor((s[7] || 0) * 3.28084);
                    const onGround = s[8];

                    // Only plot flights with valid position, in the air, and with a callsign.
                    if (lat && lon && !onGround && callsign) {
                        const tooltip = `
                            <strong>Flight: ${callsign}</strong><br>
                            Origin: ${originCountry}<br>
                            Altitude: ${altitude.toLocaleString()} ft
                        `;
                        // Create and add the marker to the map layer.
                        L.marker([lat, lon], { icon: planeIcon })
                            .bindTooltip(tooltip)
                            .addTo(flightLayer);

                        // Create and add a text log entry.
                        const newFlightLog = document.createElement('p');
                        newFlightLog.innerHTML = `<strong>${callsign}</strong> from <em>${originCountry}</em> at ${altitude.toLocaleString()} ft`;
                        flightFeedPanel.prepend(newFlightLog);

                        flightsOnMap++;
                    }
                }

                flightCounter.textContent = `(${flightsOnMap} flights)`; // Update the total count displayed.
                console.log(`Plotted ${flightsOnMap} flights.`);
            })
            .catch(err => {
                console.error("OpenSky fetch or parse failed:", err);
                flightCounter.textContent = "(Error)";
                flightFeedPanel.innerHTML = "<p style='color:red;'>Error: Could not load flight data.</p>";
            });
    }

    // Schedule the function to run periodically to update flights.
    setInterval(fetchNewFlights, FLIGHT_UPDATE_SPEED);
    fetchNewFlights(); // Load the initial flight data immediately.



    // ===============================================
    // --- CURRENT EVENTS FEED (NEWS) ---
    // ===============================================

    console.log("Initializing News Feed...");
    const newsFeedPanel = document.getElementById('news-feed'); // Container for news headlines.
    const NEWS_UPDATE_SPEED = 300000; // 5 minutes update interval.

    // Configuration for NewsAPI (Primary Source - International Focus)
    // ⚠️ IMPORTANT: Replace 'YOUR_NEWSAPI_KEY' with your actual key.
    const NEWSAPI_KEY = "023b5d193bd740c5a47da0d02516cf45";
    // Using country=gb for UK headlines as a strong source of international news.
    const INTERNATIONAL_NEWS_URL = `https://newsapi.org/v2/top-headlines?country=gb&category=general&pageSize=20&apiKey=${NEWSAPI_KEY}`;

    // Configuration for NYT Feed (Fallback Source)
    const RSS_URL = "https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml"; // The New York Times RSS feed URL.
    // Use the rss2json service to convert the XML feed into a usable JSON format.
    const RSS2JSON_URL = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(RSS_URL)}`;

    /**
     * Fetches news from the primary (NewsAPI) source,
     * and falls back to the secondary (NYT/rss2json) source if the primary fails.
     */
    function fetchNews() {
        console.log("Attempting to fetch International news from NewsAPI...");
        
        // 1. Try Primary Source (NewsAPI)
        fetch(INTERNATIONAL_NEWS_URL)
            .then(response => {
                if (!response.ok) {
                    // Throw an error if HTTP status is not 200 (e.g., 401 for bad key)
                    throw new Error(`NewsAPI request failed with status: ${response.status}`);
                }
                return response.json();
            })
            .then(data => {
                if (data.status === 'ok' && data.articles && data.articles.length > 0) {
                    newsFeedPanel.innerHTML = ""; // Clear old news

                    // Display articles from NewsAPI
                    for (let i = 0; i < data.articles.length; i++) {
                        const article = data.articles[i];
                        const title = article.title;
                        const link = article.url;

                        const newNewsItem = document.createElement('p');
                        // Add a flag emoji to visually indicate the source/focus.
                        newNewsItem.innerHTML = `🇬🇧 <a href="${link}" target="_blank" rel="noopener noreferrer">${title}</a>`;
                        newsFeedPanel.appendChild(newNewsItem);
                    }
                    console.log("Successfully loaded news from NewsAPI.");
                } else {
                    // If the fetch was technically successful but returned no data or an error status
                    console.warn("NewsAPI returned no articles. Falling back to NYT feed.");
                    fetchFallbackNews();
                }
            })
            .catch(err => {
                // This catches network errors or the error thrown above (e.g., 401 for bad key)
                console.error("NewsAPI fetch failed (Check API Key):", err.message);
                console.log("Falling back to NYT feed...");
                fetchFallbackNews(); // Fallback on error
            });
    }

    /**
     * Fetches news from the secondary (NYT via rss2json) source.
     */
    function fetchFallbackNews() {
        console.log("Fetching NYT news feed from rss2json (Fallback)...");
        
        fetch(RSS2JSON_URL)
            .then(response => response.json())
            .then(data => {
                newsFeedPanel.innerHTML = ""; // Clear old news

                if (data.status === 'ok') {
                    const items = data.items;
                    // Loop through and display up to 20 news items.
                    for (let i = 0; i < Math.min(items.length, 20); i++) {
                        const item = items[i];
                        const title = item.title;
                        const link = item.link;

                        const newNewsItem = document.createElement('p');
                        // Create a paragraph with a clickable link to the article.
                        newNewsItem.innerHTML = `<a href="${link}" target="_blank" rel="noopener noreferrer">${title}</a>`;

                        newsFeedPanel.appendChild(newNewsItem);
                    }
                    console.log("Successfully loaded fallback news from NYT.");
                } else {
                    console.error("rss2json API error:", data.message);
                    newsFeedPanel.innerHTML = "<p>Error: Could not load news feed from either source.</p>";
                }
            })
            .catch(err => {
                console.error("Fallback news fetch failed:", err);
                newsFeedPanel.innerHTML = "<p>Error: Could not load news feed from either source.</p>";
            });
    }


    // Schedule the news fetch function to run periodically.
    setInterval(fetchNews, NEWS_UPDATE_SPEED);
    fetchNews(); // Load the initial news feed immediately.

});