// Initialize map centered on Singapore
const map = L.map('map').setView([1.3521, 103.8198], 11);

// Add OpenStreetMap tiles
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19
}).addTo(map);

// Keep track of active map markers in a layer group
let markerLayerGroup = L.layerGroup().addTo(map);

// Reference the checkbox switch item from our HTML layout
const modeToggle = document.getElementById('mode-toggle');

// Hardcoded coordinates fallback array (Used now if API missing location metadata)
const stationCoordinatesFallback = {
    'S50': [1.3337, 103.7768], 'S107': [1.3337, 103.9768], 'S43': [1.3350, 103.6839], 
    'S44': [1.2819, 103.8639], 'S106': [1.4175, 103.8233], 'S108': [1.4443, 103.7859], 
    'S109': [1.4168, 103.8356], 'S111': [1.4387, 103.7849], 'S115': [1.3000, 103.7908], 
    'S116': [1.2900, 103.7008], 'S117': [1.3200, 103.6750], 'S120': [1.3600, 103.9890], 
    'S121': [1.3540, 103.9440], 'S24': [1.3583, 103.8834], 'S60': [1.3330, 103.7768], 
    'S64': [1.3818, 103.7685], 'S69': [1.3691, 103.7009], 'S71': [1.3930, 103.9027], 
    'S77': [1.4387, 103.7849], 'S79': [1.3714, 103.8228], 'S81': [1.2750, 103.8200], 
    'S86': [1.4300, 103.8356], 'S88': [1.3667, 103.8500], 'S89': [1.2800, 103.8400], 
    'S90': [1.3400, 103.9600], 'S104': [1.3683, 103.9839], 'S105': [1.3667, 103.7333]
};

function getRainfallColor(rainfall) {
    if (rainfall === 0) return '#00ff00';  // Green: No Rain
    if (rainfall < 2) return '#ffff00';    // Yellow: Light
    if (rainfall < 10) return '#ffa500';   // Orange: Moderate
    return '#ff0000';                      // Red: Heavy
}

function createRainfallMarker(rainfall) {
    const color = getRainfallColor(rainfall);
    return L.divIcon({
        className: 'custom-marker',
        // ADDED 'box-sizing: border-box;' to resolve scaling issues
        html: `<div style="
            background-color: ${color}; 
            width: 30px; 
            height: 30px; 
            border-radius: 50%; 
            border: 2px solid #333; 
            display: flex; 
            align-items: center; 
            justify-content: center; 
            font-weight: bold; 
            font-size: 11px; 
            color: #000; 
            box-shadow: 0 2px 5px rgba(0,0,0,0.2);
            box-sizing: border-box; 
        ">${rainfall.toFixed(1)}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
    });
}

// Complete function to fetch and draw data depending on toggle choice
async function fetchRainfallData() {
    const timeDisplay = document.getElementById('update-time');
    try {
        // Checked = Test File, Unchecked = Python Local Proxy
        const targetSource = modeToggle.checked ? 'mock-data.json' : '/api/rainfall';
        const response = await fetch(targetSource);
        
        if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
        
        const result = await response.json();
        
        if (result.code === 0 && result.data) {
            markerLayerGroup.clearLayers();
            
            const stations = result.data.stations;
            const readingsGroup = result.data.readings;
            
            // FIXED: Added safe verification check for structural existence 
            if (readingsGroup && readingsGroup.length > 0 && stations) {
                const latestReadingBlock = readingsGroup[readingsGroup.length - 1];
                const timestamp = new Date(latestReadingBlock.timestamp);
                const actualReadings = latestReadingBlock.data;
                
                if (timeDisplay) {
                    const modeLabel = modeToggle.checked ? '[TEST MODE]' : '[LIVE]';
                    timeDisplay.innerText = `${modeLabel} Updated: ${timestamp.toLocaleTimeString()}`;
                }
                
                stations.forEach(station => {
                    const match = actualReadings.find(r => r.stationId === station.id);
                    const rainValue = match ? match.value : 0;
                    
                    // FIXED: Implemented fallback routing to manual geolocation index
                    let coords = null;
                    if (station.labelLocation && station.labelLocation.latitude && station.labelLocation.longitude) {
                        coords = [station.labelLocation.latitude, station.labelLocation.longitude];
                    } else if (stationCoordinatesFallback[station.id]) {
                        coords = stationCoordinatesFallback[station.id];
                    }
                    
                    if (coords) {
                        const customIcon = createRainfallMarker(rainValue);
                        const marker = L.marker(coords, { icon: customIcon });
                        
                        marker.bindPopup(`
                            <strong>${station.name}</strong><br>
                            Station ID: ${station.id}<br>
                            Rainfall Amount: ${rainValue.toFixed(1)} ${result.data.readingUnit || 'mm'}
                        `);
                        markerLayerGroup.addLayer(marker);
                    }
                });
            }
        }
    } catch (error) {
        console.error('Toggle fetch error encountered:', error);
        if (timeDisplay) {
            timeDisplay.innerText = 'Failed to load source metrics.';
        }
    }
}

// Event Listener: Watch for clicks on our selector toggle button element
modeToggle.addEventListener('change', fetchRainfallData);

// Initial call when the tracker opens
fetchRainfallData();

// Run standard automatic updates every 5 minutes
setInterval(fetchRainfallData, 300000);
