// UIPayloadBuilder.js — static factory methods for constructing chat:ui payloads
// Used by all agents to convert raw tool output into typed UI payloads

export class UIPayloadBuilder {

  // ─── Core builders ────────────────────────────────────────────────────────

  static cards(cardsArray, options = {}) {
    return {
      type: 'cards',
      data: {
        title: options.title || null,
        layout: options.layout || 'grid',
        cards: (cardsArray || []).map((c, i) => ({
          id: c.id || String(i),
          title: c.title || c.name || 'Unknown',
          subtitle: c.subtitle || c.cuisine || c.company || c.genre || c.artist || c.category || null,
          description: c.description || c.overview || c.plot || c.excerpt || c.summary || null,
          image: c.image || c.poster || c.thumbnail || c.photo || c.img || null,
          badge: c.badge || null,
          badgeColor: c.badgeColor || 'green',
          rating: typeof c.rating === 'number' ? c.rating : (parseFloat(c.rating) || null),
          ratingCount: c.ratingCount || c.reviews || null,
          price: c.price || null,
          tags: Array.isArray(c.tags) ? c.tags : (c.tags ? [c.tags] : []),
          metadata: Array.isArray(c.metadata) ? c.metadata : [],
          lat: c.lat || null,
          lng: c.lng || null,
          actions: Array.isArray(c.actions) ? c.actions : [],
        })),
      },
    };
  }

  static map(markers, options = {}) {
    const validMarkers = (markers || []).filter(m => m.lat && m.lng);
    const center = options.center ||
      (validMarkers[0] ? { lat: validMarkers[0].lat, lng: validMarkers[0].lng } : { lat: 20.5937, lng: 78.9629 });
    return {
      type: 'map',
      data: {
        center,
        zoom: options.zoom || 13,
        height: options.height || 300,
        markers: validMarkers.map((m, i) => ({
          id: m.id || String(i),
          lat: m.lat,
          lng: m.lng,
          title: m.title || m.name || 'Location',
          description: m.description || null,
          color: m.color || 'red',
        })),
      },
    };
  }

  static info(title, items, options = {}) {
    return {
      type: 'info',
      data: {
        title,
        icon: options.icon || null,
        accentColor: options.accentColor || '#6366f1',
        items: (items || []).map(item => ({
          label: item.label,
          value: String(item.value ?? '—'),
          highlight: item.highlight || false,
          positive: item.positive !== undefined ? item.positive : null,
        })),
        actions: Array.isArray(options.actions) ? options.actions : [],
      },
    };
  }

  static actions(actionsArray, title = null) {
    return {
      type: 'actions',
      data: { title, actions: actionsArray || [] },
    };
  }

  static form(title, fields, messageTemplate, agentId, submitLabel = 'Search') {
    return {
      type: 'form',
      data: { title, submitLabel, agentId, fields: fields || [], messageTemplate },
    };
  }

  static list(title, items) {
    return {
      type: 'list',
      data: { title, items: items || [] },
    };
  }

  static quiz(question, options, explanation) {
    return {
      type: 'quiz',
      data: { question, options: options || [], explanation: explanation || '' },
    };
  }

  // ─── Domain-specific parsers ──────────────────────────────────────────────

  /** Parse weather tool string output into an info panel */
  static fromWeatherString(rawText, cityName) {
    if (!rawText) return null;
    const lines = rawText.split('\n').filter(Boolean);
    const items = [];
    const extract = (keyword, label, opts = {}) => {
      const line = lines.find(l => l.toLowerCase().includes(keyword.toLowerCase()));
      if (line) {
        const val = line.split(':').slice(1).join(':').trim().replace(/[*_]/g, '');
        if (val) items.push({ label, value: val, ...opts });
      }
    };
    extract('temperature', 'Temperature', { highlight: true });
    extract('feels like', 'Feels Like');
    extract('condition', 'Condition', { highlight: true });
    extract('humidity', 'Humidity');
    extract('wind', 'Wind Speed');
    extract('pressure', 'Pressure');
    extract('visibility', 'Visibility');
    extract('uv', 'UV Index');
    extract('sunrise', 'Sunrise');
    extract('sunset', 'Sunset');

    const city = cityName || 'Weather';
    return UIPayloadBuilder.info(`🌤️ ${city}`, items, {
      icon: 'Cloud',
      accentColor: '#3b82f6',
      actions: [
        { label: 'AccuWeather', icon: 'ExternalLink', type: 'url', url: `https://www.accuweather.com/en/search-locations?query=${encodeURIComponent(city)}`, style: 'primary' },
        { label: 'Weather.com', icon: 'ExternalLink', type: 'url', url: `https://weather.com/weather/today/l/${encodeURIComponent(city)}`, style: 'secondary' },
      ],
    });
  }

  /** Parse crypto/finance tool string output into an info panel */
  static fromCryptoString(rawText, coinName) {
    if (!rawText) return null;
    const lines = rawText.split('\n').filter(Boolean);
    const items = [];
    for (const line of lines) {
      if (/price/i.test(line)) items.push({ label: 'Price', value: line.split(':').slice(1).join(':').trim(), highlight: true });
      else if (/24h change/i.test(line)) {
        const val = line.split(':').slice(1).join(':').trim();
        items.push({ label: '24h Change', value: val, positive: !val.startsWith('-') });
      } else if (/7d change/i.test(line)) {
        const val = line.split(':').slice(1).join(':').trim();
        items.push({ label: '7d Change', value: val, positive: !val.startsWith('-') });
      } else if (/market cap/i.test(line)) items.push({ label: 'Market Cap', value: line.split(':').slice(1).join(':').trim() });
      else if (/volume/i.test(line)) items.push({ label: '24h Volume', value: line.split(':').slice(1).join(':').trim() });
      else if (/rank/i.test(line)) items.push({ label: 'Rank', value: line.split(':').slice(1).join(':').trim() });
    }
    const slug = (coinName || '').toLowerCase().replace(/\s+/g, '-');
    return UIPayloadBuilder.info(`₿ ${coinName || 'Crypto'}`, items, {
      icon: 'TrendingUp',
      accentColor: '#f59e0b',
      actions: [
        { label: 'CoinGecko', icon: 'ExternalLink', type: 'url', url: `https://www.coingecko.com/en/coins/${slug}`, style: 'primary' },
        { label: 'Buy on CoinDCX', icon: 'ShoppingBag', type: 'url', url: `https://coindcx.com/trade/${(coinName || 'BTC').toUpperCase()}USDT`, style: 'secondary' },
      ],
    });
  }

  /** Parse stock/NSE tool output into an info panel */
  static fromStockString(rawText, symbol) {
    if (!rawText) return null;
    const lines = rawText.split('\n').filter(Boolean);
    const items = [];
    for (const line of lines) {
      if (/current price|last price/i.test(line)) items.push({ label: 'Price', value: line.split(':').slice(1).join(':').trim(), highlight: true });
      else if (/change/i.test(line) && /%/.test(line)) {
        const val = line.split(':').slice(1).join(':').trim();
        items.push({ label: 'Change', value: val, positive: !val.startsWith('-') });
      } else if (/open/i.test(line)) items.push({ label: 'Open', value: line.split(':').slice(1).join(':').trim() });
      else if (/high/i.test(line)) items.push({ label: 'High', value: line.split(':').slice(1).join(':').trim() });
      else if (/low/i.test(line)) items.push({ label: 'Low', value: line.split(':').slice(1).join(':').trim() });
      else if (/volume/i.test(line)) items.push({ label: 'Volume', value: line.split(':').slice(1).join(':').trim() });
      else if (/52.week/i.test(line)) items.push({ label: '52W Range', value: line.split(':').slice(1).join(':').trim() });
      else if (/market cap/i.test(line)) items.push({ label: 'Market Cap', value: line.split(':').slice(1).join(':').trim() });
    }
    const sym = (symbol || '').toUpperCase();
    return UIPayloadBuilder.info(`📈 ${sym}`, items, {
      icon: 'BarChart2',
      accentColor: '#10b981',
      actions: [
        { label: 'NSE India', icon: 'ExternalLink', type: 'url', url: `https://www.nseindia.com/get-quotes/equity?symbol=${sym}`, style: 'primary' },
        { label: 'Moneycontrol', icon: 'ExternalLink', type: 'url', url: `https://www.moneycontrol.com/stocks/cptmarket/compsearchnew.php?search_data=${sym}`, style: 'secondary' },
      ],
    });
  }

  /** Parse OSM places array into card + map payloads */
  static fromOSMPlaces(places, type = 'restaurant') {
    const deepLinks = {
      restaurant: (name) => [
        { label: 'Zomato', icon: 'UtensilsCrossed', type: 'url', url: `https://www.zomato.com/search?q=${encodeURIComponent(name)}`, style: 'primary' },
        { label: 'Swiggy', icon: 'ShoppingBag', type: 'url', url: `https://www.swiggy.com/search?query=${encodeURIComponent(name)}`, style: 'secondary' },
      ],
      hotel: (name) => [
        { label: 'MakeMyTrip', icon: 'Hotel', type: 'url', url: `https://www.makemytrip.com/hotels/hotel-search?searchText=${encodeURIComponent(name)}`, style: 'primary' },
        { label: 'Booking.com', icon: 'ExternalLink', type: 'url', url: `https://www.booking.com/search.html?ss=${encodeURIComponent(name)}`, style: 'secondary' },
      ],
      hospital: (name, lat, lng) => [
        { label: 'Get Directions', icon: 'Navigation', type: 'url', url: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, style: 'primary' },
        { label: 'Practo', icon: 'ExternalLink', type: 'url', url: `https://www.practo.com/search?results_type=doctor&q=${encodeURIComponent(name)}`, style: 'secondary' },
      ],
      gym: (name, lat, lng) => [
        { label: 'Get Directions', icon: 'Navigation', type: 'url', url: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, style: 'primary' },
        { label: 'YouTube Exercises', icon: 'Play', type: 'url', url: `https://www.youtube.com/results?search_query=gym+workout`, style: 'secondary' },
      ],
      vet: (name, lat, lng) => [
        { label: 'Get Directions', icon: 'Navigation', type: 'url', url: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, style: 'primary' },
        { label: 'PetMD', icon: 'ExternalLink', type: 'url', url: `https://www.petmd.com`, style: 'secondary' },
      ],
      service: (name, lat, lng) => [
        { label: 'Get Directions', icon: 'Navigation', type: 'url', url: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, style: 'primary' },
        { label: 'Urban Company', icon: 'ExternalLink', type: 'url', url: `https://www.urbancompany.com`, style: 'secondary' },
      ],
      car_service: (name, lat, lng) => [
        { label: 'Get Directions', icon: 'Navigation', type: 'url', url: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, style: 'primary' },
        { label: 'Open in Maps', icon: 'MapPin', type: 'url', url: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}&zoom=15`, style: 'secondary' },
      ],
    };

    const cards = places.slice(0, 6).map((p, i) => ({
      id: String(i),
      title: p.name || p.title || 'Unnamed',
      subtitle: p.cuisine || p.type || p.amenity || p.category || null,
      description: p.address || p.description || null,
      image: p.image || null,
      badge: p.open ? 'OPEN' : null,
      badgeColor: 'green',
      rating: p.rating || null,
      price: p.price || null,
      tags: p.tags || [],
      metadata: [
        p.distance ? { label: 'Distance', value: p.distance } : null,
        p.phone ? { label: 'Phone', value: p.phone } : null,
        p.hours ? { label: 'Hours', value: p.hours } : null,
      ].filter(Boolean),
      lat: p.lat || null,
      lng: p.lng || null,
      actions: (deepLinks[type] || deepLinks.restaurant)(p.name || '', p.lat, p.lng),
    }));

    const markers = places
      .filter(p => p.lat && p.lng)
      .slice(0, 10)
      .map((p, i) => ({
        id: String(i),
        lat: p.lat,
        lng: p.lng,
        title: p.name || 'Location',
        description: p.distance ? `${p.distance} away` : null,
        color: 'red',
      }));

    return {
      cards: UIPayloadBuilder.cards(cards, { layout: 'list' }),
      map: markers.length > 0 ? UIPayloadBuilder.map(markers) : null,
    };
  }

  /** Parse RSS news items into cards payload */
  static fromNewsItems(rawText) {
    if (!rawText) return null;
    // Parse the formatted text from RSSNewsTool / HackerNewsTool
    const lines = rawText.split('\n');
    const cards = [];
    let current = null;

    for (const line of lines) {
      const titleMatch = line.match(/^\d+\.\s+\*\*(.+?)\*\*/);
      if (titleMatch) {
        if (current) cards.push(current);
        current = { title: titleMatch[1], subtitle: null, description: null, link: null, date: null };
      } else if (current) {
        const dateMatch = line.match(/📅\s+(.+)/);
        const linkMatch = line.match(/🔗\s+(https?:\/\/\S+)/);
        const sourceMatch = line.match(/📌\s+(.+?)\s*\|/);
        if (dateMatch) current.date = dateMatch[1].trim();
        if (linkMatch) current.link = linkMatch[1].trim();
        if (sourceMatch) current.subtitle = sourceMatch[1].trim();
        if (!line.startsWith('   📅') && !line.startsWith('   🔗') && !line.startsWith('   📌') && line.startsWith('   ') && line.trim()) {
          current.description = (current.description || '') + line.trim() + ' ';
        }
      }
    }
    if (current) cards.push(current);

    const builtCards = cards.slice(0, 8).map((c, i) => ({
      id: String(i),
      title: c.title,
      subtitle: c.subtitle || c.date || 'News',
      description: (c.description || '').slice(0, 140),
      image: null,
      tags: [],
      metadata: c.date ? [{ label: 'Published', value: c.date }] : [],
      actions: c.link ? [{ label: 'Read Article', icon: 'ExternalLink', type: 'url', url: c.link, style: 'primary' }] : [],
    }));

    return builtCards.length > 0 ? UIPayloadBuilder.cards(builtCards, { layout: 'list', title: '📰 Live News' }) : null;
  }

  /** Build a travel/booking form payload */
  static travelSearchForm(agentId = 'travel-agent') {
    return UIPayloadBuilder.form(
      '✈️ Search Flights',
      [
        { name: 'from', label: 'From City', type: 'text', placeholder: 'Mumbai', required: true },
        { name: 'to', label: 'To City', type: 'text', placeholder: 'Delhi', required: true },
        { name: 'date', label: 'Travel Date', type: 'date', required: false },
        { name: 'passengers', label: 'Passengers', type: 'select', required: false,
          options: [{ label: '1 Adult', value: '1' }, { label: '2 Adults', value: '2' }, { label: '3 Adults', value: '3' }, { label: '4+ Adults', value: '4' }] },
      ],
      'Find flights from {from} to {to} on {date} for {passengers} passengers',
      agentId
    );
  }

  /** Build a hotel search form payload */
  static hotelSearchForm(agentId = 'hotel-agent') {
    return UIPayloadBuilder.form(
      '🏨 Search Hotels',
      [
        { name: 'city', label: 'City', type: 'text', placeholder: 'Goa', required: true },
        { name: 'checkin', label: 'Check-in', type: 'date', required: false },
        { name: 'checkout', label: 'Check-out', type: 'date', required: false },
        { name: 'guests', label: 'Guests', type: 'select', required: false,
          options: [{ label: '1 Guest', value: '1' }, { label: '2 Guests', value: '2' }, { label: '4 Guests', value: '4' }] },
      ],
      'Find hotels in {city} for {guests} guests from {checkin} to {checkout}',
      agentId
    );
  }

  /** Build a restaurant search form payload */
  static restaurantSearchForm(agentId = 'restaurant-agent') {
    return UIPayloadBuilder.form(
      '🍽️ Find Restaurants',
      [
        { name: 'location', label: 'Location / Area', type: 'text', placeholder: 'Koramangala, Bangalore', required: true },
        { name: 'cuisine', label: 'Cuisine (optional)', type: 'text', placeholder: 'Italian, Chinese, etc.', required: false },
      ],
      'Find {cuisine} restaurants near {location}',
      agentId
    );
  }
}
