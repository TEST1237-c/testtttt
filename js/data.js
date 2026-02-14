// Données des films et séries - Supabase (partagé) ou localStorage (fallback)
const STORAGE_KEY = 'novaStream_content';

const DEFAULT_FILMS = [
    {
        id: 'zootopia2',
        title: 'Zootopia 2',
        image: 'image/Zootopie2.png',
        videoUrl: 'https://edefd9d52b5f321b4fc1877dabf010b3.r2.cloudflarestorage.com/cgave/MOVIES/1084242/VF/01.mp4?X-Amz-Content-Sha256=UNSIGNED-PAYLOAD&X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=457254629b6929aa015a1989ab1049c6%2F20260214%2Fauto%2Fs3%2Faws4_request&X-Amz-Date=20260214T022503Z&X-Amz-SignedHeaders=host&X-Amz-Expires=2097&X-Amz-Signature=e051c0a52ede8403f447c27c47d9e94948776b5f8557dff66928126e38e4ed7b',
        year: '2025',
        genre: 'Animation',
        duration: '108'
    }
];

// Cache local (mis à jour par Supabase ou localStorage)
let contentCache = { films: DEFAULT_FILMS.slice(), series: [] };

function isSupabaseConfigured() {
    return typeof SUPABASE_URL === 'string' && SUPABASE_URL.length > 0 &&
           typeof SUPABASE_ANON_KEY === 'string' && SUPABASE_ANON_KEY.length > 0;
}

function supabaseFetch(path, options = {}) {
    if (!isSupabaseConfigured()) return Promise.reject(new Error('Supabase non configuré'));
    const url = SUPABASE_URL.replace(/\/$/, '') + '/rest/v1' + path;
    return fetch(url, {
        ...options,
        headers: {
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
            'Content-Type': 'application/json',
            'Prefer': 'return=representation',
            ...options.headers
        }
    });
}

// Charge le contenu depuis Supabase (visible par tous)
async function loadContentAsync() {
    if (!isSupabaseConfigured()) {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) {
                const data = JSON.parse(saved);
                contentCache = {
                    films: data.films && data.films.length ? data.films : DEFAULT_FILMS,
                    series: data.series || []
                };
            }
        } catch (e) {}
        return contentCache;
    }

    try {
        const [filmsRes, seriesRes] = await Promise.all([
            supabaseFetch('/content?type=eq.film&order=created_at.asc&select=*'),
            supabaseFetch('/content?type=eq.serie&order=created_at.asc&select=*')
        ]);

        const filmsData = filmsRes.ok ? await filmsRes.json() : [];
        const seriesData = seriesRes.ok ? await seriesRes.json() : [];

        const toItem = (row) => ({
            id: row.id,
            title: row.title,
            image: row.image || '',
            videoUrl: row.video_url,
            duration: row.duration || '-',
            year: row.year || '-',
            genre: row.genre || '-'
        });

        contentCache = {
            films: filmsData.length > 0 ? filmsData.map(toItem) : DEFAULT_FILMS.map(f => ({ ...f })),
            series: seriesData.map(toItem)
        };

        localStorage.setItem(STORAGE_KEY, JSON.stringify(contentCache));
    } catch (e) {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) {
                const data = JSON.parse(saved);
                contentCache = {
                    films: data.films && data.films.length ? data.films : DEFAULT_FILMS,
                    series: data.series || []
                };
            }
        } catch (err) {}
    }
    return contentCache;
}

function getContent() {
    return contentCache;
}

function saveContentLocal(content) {
    contentCache = content;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(content));
}

async function addItem(category, item) {
    const type = category === 'film' ? 'film' : 'serie';
    const row = {
        type,
        title: item.title,
        image: item.image || '',
        video_url: item.videoUrl,
        duration: item.duration || '-',
        year: item.year || '-',
        genre: item.genre || '-'
    };

    if (isSupabaseConfigured()) {
        try {
            const res = await supabaseFetch('/content', {
                method: 'POST',
                body: JSON.stringify(row)
            });
            if (!res.ok) throw new Error(await res.text());
            const [created] = await res.json();
            const newItem = {
                id: created.id,
                title: created.title,
                image: created.image,
                videoUrl: created.video_url,
                duration: created.duration,
                year: created.year,
                genre: created.genre
            };
            const content = getContent();
            if (type === 'film') {
                const others = content.films.filter(f => f.id !== 'zootopia2');
                content.films = others.length > 0 ? [...others, newItem] : [newItem];
            } else {
                content.series.push(newItem);
            }
            saveContentLocal(content);
            return newItem;
        } catch (e) {
            console.error('Erreur Supabase:', e);
            throw e;
        }
    }

    item.id = 'item_' + Date.now();
    const content = getContent();
    const list = type === 'film' ? content.films : content.series;
    list.push(item);
    saveContentLocal(content);
    return item;
}

async function deleteItem(category, id) {
    const type = category === 'film' ? 'film' : 'serie';

    if (isSupabaseConfigured() && !id.startsWith('zootopia') && !id.startsWith('item_')) {
        try {
            const res = await supabaseFetch('/content?id=eq.' + id, { method: 'DELETE' });
            if (!res.ok) throw new Error(await res.text());
        } catch (e) {
            console.error('Erreur Supabase:', e);
            throw e;
        }
    }

    const content = getContent();
    const list = type === 'film' ? content.films : content.series;
    const filtered = list.filter(item => item.id !== id);
    if (type === 'film') {
        content.films = filtered.length ? filtered : DEFAULT_FILMS;
    } else {
        content.series = filtered;
    }
    saveContentLocal(content);
}

async function updateItem(category, id, updates) {
    const type = category === 'film' ? 'film' : 'serie';
    const content = getContent();
    const list = type === 'film' ? content.films : content.series;
    const index = list.findIndex(item => item.id === id);
    if (index === -1) return false;

    if (isSupabaseConfigured() && !id.startsWith('zootopia') && !id.startsWith('item_')) {
        try {
            const body = {};
            if (updates.title !== undefined) body.title = updates.title;
            if (updates.image !== undefined) body.image = updates.image;
            if (updates.videoUrl !== undefined) body.video_url = updates.videoUrl;
            if (updates.duration !== undefined) body.duration = updates.duration;
            if (updates.year !== undefined) body.year = updates.year;
            if (updates.genre !== undefined) body.genre = updates.genre;

            const res = await supabaseFetch('/content?id=eq.' + id, {
                method: 'PATCH',
                body: JSON.stringify(body)
            });
            if (!res.ok) throw new Error(await res.text());
        } catch (e) {
            console.error('Erreur Supabase:', e);
            throw e;
        }
    }

    list[index] = { ...list[index], ...updates };
    saveContentLocal(content);
    return true;
}

function getItemById(category, id) {
    const content = getContent();
    const list = category === 'film' ? content.films : content.series;
    return list.find(item => item.id === id) || null;
}
