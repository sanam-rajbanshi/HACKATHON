        // Configuration
        const MAPTILER_KEY = 'oqJYwnP7kTVcZ84voDwo';
        const BIRATNAGAR_CENTER = [26.4525, 87.2718];
        
        // State
        let map;
        let selectedMode = 'bike';
        let startMarker = null;
        let endMarker = null;
        let startCoords = null;
        let endCoords = null;
        let routeLayers = [];
        let clickMode = 'start';

        // Initialize map
        function initMap() {
            map = L.map('map').setView(BIRATNAGAR_CENTER, 13);

            L.tileLayer(`https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`, {
                attribution: '© MapTiler © OpenStreetMap',
                maxZoom: 19
            }).addTo(map);

            map.on('click', function(e) {
                if (clickMode === 'start') {
                    setStartPoint(e.latlng);
                    clickMode = 'end';
                } else {
                    setEndPoint(e.latlng);
                    clickMode = 'start';
                }
            });
        }

        function setStartPoint(latlng) {
            startCoords = latlng;
            if (startMarker) {
                map.removeLayer(startMarker);
            }
            
            const startIcon = L.divIcon({
                className: 'custom-marker',
                html: '<div style="background: #4caf50; width: 35px; height: 35px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; border: 3px solid white; box-shadow: 0 2px 8px rgba(0,0,0,0.4);">S</div>',
                iconSize: [35, 35]
            });
            
            startMarker = L.marker(latlng, { icon: startIcon, draggable: true }).addTo(map);
            startMarker.on('dragend', function(e) {
                startCoords = e.target.getLatLng();
                reverseGeocode(startCoords, 'start');
            });
            
            reverseGeocode(latlng, 'start');
        }

        function setEndPoint(latlng) {
            endCoords = latlng;
            if (endMarker) {
                map.removeLayer(endMarker);
            }
            
            const endIcon = L.divIcon({
                className: 'custom-marker',
                html: '<div style="background: #f44336; width: 35px; height: 35px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; border: 3px solid white; box-shadow: 0 2px 8px rgba(0,0,0,0.4);">E</div>',
                iconSize: [35, 35]
            });
            
            endMarker = L.marker(latlng, { icon: endIcon, draggable: true }).addTo(map);
            endMarker.on('dragend', function(e) {
                endCoords = e.target.getLatLng();
                reverseGeocode(endCoords, 'end');
            });
            
            reverseGeocode(latlng, 'end');
        }

        async function reverseGeocode(latlng, type) {
            try {
                const response = await fetch(`https://api.maptiler.com/geocoding/${latlng.lng},${latlng.lat}.json?key=${MAPTILER_KEY}`);
                const data = await response.json();
                
                if (data.features && data.features.length > 0) {
                    const address = data.features[0].place_name;
                    document.getElementById(type === 'start' ? 'start' : 'destination').value = address;
                }
            } catch (error) {
                console.error('Geocoding error:', error);
            }
        }

        async function geocodeAddress(address) {
            try {
                const response = await fetch(`https://api.maptiler.com/geocoding/${encodeURIComponent(address)}.json?key=${MAPTILER_KEY}`);
                const data = await response.json();
                
                if (data.features && data.features.length > 0) {
                    const coords = data.features[0].geometry.coordinates;
                    return { lng: coords[0], lat: coords[1] };
                }
                return null;
            } catch (error) {
                console.error('Geocoding error:', error);
                return null;
            }
        }

        function useCurrentLocation(type) {
            if (navigator.geolocation) {
                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        const latlng = {
                            lat: position.coords.latitude,
                            lng: position.coords.longitude
                        };
                        
                        if (type === 'start') {
                            setStartPoint(latlng);
                            map.setView(latlng, 14);
                        }
                    },
                    (error) => {
                        showError('Unable to get your location. Please enter address manually.');
                    }
                );
            } else {
                showError('Geolocation is not supported by your browser.');
            }
        }

        function selectMode(mode) {
            selectedMode = mode;
            document.querySelectorAll('.mode-btn').forEach(btn => btn.classList.remove('active'));
            document.getElementById(`mode-${mode}`).classList.add('active');
        }

        async function calculateRoutes() {
            const startInput = document.getElementById('start').value;
            const destInput = document.getElementById('destination').value;

            if (!startInput || !destInput) {
                showError('Please enter both start and destination locations.');
                return;
            }

            clearRoutes();
            
            const loadingIndicator = document.getElementById('loadingIndicator');
            const findBtn = document.getElementById('findRouteBtn');
            
            loadingIndicator.style.display = 'block';
            findBtn.disabled = true;
            document.getElementById('errorMessage').style.display = 'none';

            try {
                if (!startCoords) {
                    const startLatLng = await geocodeAddress(startInput);
                    if (startLatLng) {
                        setStartPoint(startLatLng);
                    } else {
                        throw new Error('Could not find start location. Please click on the map or enter a valid address.');
                    }
                }

                if (!endCoords) {
                    const endLatLng = await geocodeAddress(destInput);
                    if (endLatLng) {
                        setEndPoint(endLatLng);
                    } else {
                        throw new Error('Could not find destination. Please click on the map or enter a valid address.');
                    }
                }

                await fetchRoutes();

            } catch (error) {
                showError(error.message);
            } finally {
                loadingIndicator.style.display = 'none';
                findBtn.disabled = false;
            }
        }

        async function fetchRoutes() {
            const coords = `${startCoords.lng},${startCoords.lat};${endCoords.lng},${endCoords.lat}`;
            
            try {
                // Use OSRM (OpenStreetMap Routing Machine) as fallback
                const response = await fetch(
                    `https://router.project-osrm.org/route/v1/${selectedMode === 'drive' ? 'driving' : selectedMode === 'bike' ? 'cycling' : 'foot'}/${coords}?overview=full&geometries=geojson&steps=true&alternatives=true`
                );
                
                if (!response.ok) {
                    throw new Error('Routing service unavailable');
                }
                
                const data = await response.json();
                
                if (data.routes && data.routes.length > 0) {
                    displayRoutes(data.routes);
                } else {
                    throw new Error('No routes found between these locations. Please try different points.');
                }
            } catch (error) {
                console.error('Routing error:', error);
                showError('Could not calculate routes. Please ensure both points are accessible by ' + selectedMode + ' and try again.');
            }
        }

        function displayRoutes(routes) {
            const panel = document.getElementById('routesPanel');
            panel.innerHTML = '';

            const routeNames = ['Fastest Route', 'Alternative Route', 'Scenic Route'];
            const colors = ['#1E88E5', '#43A047', '#FB8C00'];

            routes.slice(0, 3).forEach((route, index) => {
                const durationMin = Math.round(route.duration / 60);
                const durationHours = Math.floor(durationMin / 60);
                const remainingMin = durationMin % 60;
                const timeDisplay = durationHours > 0 ? `${durationHours}h ${remainingMin}m` : `${durationMin} min`;
                
                const distance = (route.distance / 1000).toFixed(2);
                
                const speeds = { walk: 5, bike: 15, drive: 40 };
                const avgSpeed = speeds[selectedMode];

                const card = document.createElement('div');
                card.className = 'route-card';
                card.onclick = () => selectRoute(index, routes);
                
                let stepsHtml = '';
                if (route.legs && route.legs[0] && route.legs[0].steps) {
                    const steps = route.legs[0].steps.slice(0, 5);
                    stepsHtml = '<div class="route-steps">';
                    steps.forEach((step, i) => {
                        const instruction = step.maneuver.instruction || getManeuverInstruction(step.maneuver);
                        const stepDistance = (step.distance / 1000).toFixed(1);
                        stepsHtml += `
                            <div class="step-item">
                                <span class="step-icon">${getManeuverIcon(step.maneuver.type)}</span>
                                <span>${instruction} (${stepDistance} km)</span>
                            </div>
                        `;
                    });
                    if (route.legs[0].steps.length > 5) {
                        stepsHtml += `<div class="step-item"><span class="step-icon">...</span><span>+${route.legs[0].steps.length - 5} more steps</span></div>`;
                    }
                    stepsHtml += '</div>';
                }
                
                card.innerHTML = `
                    <div class="route-header">
                        <div class="route-name">${routeNames[index] || `Route ${index + 1}`}</div>
                        <div class="route-time">${timeDisplay}</div>
                    </div>
                    <div class="route-stats">
                        <div class="stat">
                            <div class="stat-label">Distance</div>
                            <div class="stat-value">${distance} km</div>
                        </div>
                        <div class="stat">
                            <div class="stat-label">Avg Speed</div>
                            <div class="stat-value">${avgSpeed} km/h</div>
                        </div>
                        <div class="stat">
                            <div class="stat-label">ETA</div>
                            <div class="stat-value">${getArrivalTime(durationMin)}</div>
                        </div>
                        <div class="stat">
                            <div class="stat-label">Mode</div>
                            <div class="stat-value">${selectedMode === 'walk' ? '🚶 Walk' : selectedMode === 'bike' ? '🚴 Bike' : '🚗 Drive'}</div>
                        </div>
                    </div>
                    <div class="route-explanation">
                        <strong>Route Info:</strong> ${getRouteDescription(index, distance, durationMin)}
                    </div>
                    ${stepsHtml}
                `;
                
                panel.appendChild(card);

                drawRoute(route, colors[index], index === 0);
            });

            document.querySelector('.route-card').classList.add('selected');
        }

        function getManeuverIcon(type) {
            const icons = {
                'turn': '↻',
                'new name': '→',
                'depart': '🚀',
                'arrive': '🏁',
                'merge': '⤴',
                'on ramp': '↗',
                'off ramp': '↘',
                'fork': '⑂',
                'end of road': '⊣',
                'continue': '→',
                'roundabout': '⭯',
                'rotary': '⭯',
                'exit roundabout': '↗'
            };
            return icons[type] || '→';
        }

        function getManeuverInstruction(maneuver) {
            const type = maneuver.type;
            const modifier = maneuver.modifier;
            
            if (type === 'depart') return 'Start your journey';
            if (type === 'arrive') return 'You have arrived';
            if (type === 'turn' && modifier) return `Turn ${modifier}`;
            if (type === 'continue') return 'Continue straight';
            
            return 'Continue on route';
        }

        function getArrivalTime(durationMin) {
            const now = new Date();
            now.setMinutes(now.getMinutes() + durationMin);
            return now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        }

        function getRouteDescription(index, distance, duration) {
            const descriptions = [
                `The quickest route covering ${distance} km in approximately ${duration} minutes.`,
                `An alternative path that may avoid busy areas, taking ${duration} minutes.`,
                `A different route option covering ${distance} km.`
            ];
            return descriptions[index] || `Calculated route based on current conditions.`;
        }

        function drawRoute(route, color, fitBounds = false) {
            const coordinates = route.geometry.coordinates.map(coord => [coord[1], coord[0]]);
            
            // Draw animated route line
            const polyline = L.polyline(coordinates, {
                color: color,
                weight: 6,
                opacity: 0.8,
                dashArray: '10, 10',
                className: 'route-line-animated'
            }).addTo(map);
            
            routeLayers.push(polyline);

            if (fitBounds) {
                const bounds = L.latLngBounds(coordinates);
                map.fitBounds(bounds, { padding: [80, 80] });
            }
        }

        function selectRoute(index, routes) {
            const cards = document.querySelectorAll('.route-card');
            cards.forEach((card, i) => {
                if (i === index) {
                    card.classList.add('selected');
                } else {
                    card.classList.remove('selected');
                }
            });

            if (routeLayers[index]) {
                routeLayers[index].bringToFront();
            }
        }

        function clearRoutes() {
            routeLayers.forEach(layer => map.removeLayer(layer));
            routeLayers = [];
            document.getElementById('routesPanel').innerHTML = '';
        }

        function showError(message) {
            const errorDiv = document.getElementById('errorMessage');
            errorDiv.textContent = '⚠️ ' + message;
            errorDiv.style.display = 'block';
            setTimeout(() => {
                errorDiv.style.display = 'none';
            }, 5000);
        }

        window.onload = function() {
            initMap();
        };