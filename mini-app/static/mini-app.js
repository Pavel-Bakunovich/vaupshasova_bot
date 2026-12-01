// Initialize Telegram WebApp
const webApp = window.Telegram.WebApp;
webApp.ready();
webApp.expand();
// Stop vertical swipes inside the app from minimizing/closing the mini-app
// (Bot API 7.7+). The app can still be closed from Telegram's header.
if (typeof webApp.disableVerticalSwipes === 'function') {
    webApp.disableVerticalSwipes();
}

// Get user data from Telegram (or mock for testing)
let user = webApp.initDataUnsafe?.user;
const openedInTelegram = !!(user && user.id);
if (!user || !user.id) {
    // Mock user for browser testing
    user = { id: 343151297, first_name: 'Паша', last_name: 'Бакунович Тест' };
    console.log('Using mock user for testing:', user);
}
let currentPlayerData = null;
let goldenVaupshasAwards = null;
let goldenVaupshasView = 'year';
let playerNameIndex = new Map();
let profileReturnScreen = 'home-screen';
let profileRequestId = 0;

// Initialization
document.addEventListener('DOMContentLoaded', function() {
    document.addEventListener('click', event => {
        const playerLinkElement = event.target instanceof Element
            ? event.target.closest('.player-link')
            : null;
        if (playerLinkElement) openPlayerProfile(playerLinkElement.dataset.playerId);
    });
    if (user && user.id) {
        initializeApp();
    } else {
        console.error('Cannot get user from Telegram');
    }
});

async function initializeApp() {
    logAppOpen();
    await loadPlayerNameIndex();
    await loadPlayerData();
    await loadSquadList();
}

async function loadPlayerNameIndex() {
    try {
        const response = await fetch('/api/alltime-stats');
        if (!response.ok) throw new Error('Failed to load player name index');
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Failed to load player name index');

        playerNameIndex = new Map();
        for (const player of data.stats) {
            const name = `${player.first_name || ''} ${player.last_name || ''}`.trim();
            const key = name.toLocaleLowerCase('ru');
            if (playerNameIndex.has(key)) {
                playerNameIndex.set(key, null);
            } else {
                playerNameIndex.set(key, player.player_id);
            }
        }
    } catch (error) {
        console.error('Error loading player name index:', error);
    }
}

function playerLink(name, playerId = null) {
    const displayName = String(name ?? '');
    const indexedId = playerNameIndex.get(displayName.trim().toLocaleLowerCase('ru'));
    const resolvedId = playerId ?? indexedId;
    const numericId = Number(resolvedId);
    if (!Number.isInteger(numericId) || numericId <= 0) return escapeHtml(displayName);
    return `<button type="button" class="player-link" data-player-id="${numericId}">${escapeHtml(displayName)}</button>`;
}

function playerNamesAsLinks(names) {
    return String(names ?? '').split(/\s*,\s*/).map(name => playerLink(name)).join(', ');
}

function openPlayerProfile(playerId) {
    const parsedPlayerId = Number(playerId);
    if (!Number.isInteger(parsedPlayerId) || parsedPlayerId <= 0) return;
    if (document.getElementById('player-profile-screen').classList.contains('active') === false) {
        const activeScreen = document.querySelector('.screen.active');
        profileReturnScreen = activeScreen ? activeScreen.id : 'home-screen';
    }
    showScreen('player-profile-screen');
    loadPlayerProfile(parsedPlayerId);
}

function returnFromPlayerProfile() {
    showScreen(profileReturnScreen || 'home-screen');
}

async function loadPlayerProfile(playerId) {
    const content = document.getElementById('player-profile-content');
    const requestId = ++profileRequestId;
    content.innerHTML = '<div class="loading">Загрузка профиля...</div>';
    document.getElementById('player-profile-name').textContent = 'Загрузка...';
    try {
        const response = await fetch(`/api/players/${playerId}/profile`);
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || 'Failed to load player profile');
        if (requestId !== profileRequestId) return;

        document.getElementById('player-profile-name').textContent = data.player.display_name;
        renderPlayerProfile(data, content);
    } catch (error) {
        if (requestId !== profileRequestId) return;
        console.error('Error loading player profile:', error);
        document.getElementById('player-profile-name').textContent = '';
        content.innerHTML = '<div class="error">Ошибка при загрузке профиля игрока</div>';
    }
}

function renderPlayerProfile(profile, content) {
    const seasonRows = profile.season_stats.map(stat => `
        <tr>
            <td>${escapeHtml(stat.season)}</td>
            <td>${escapeHtml(stat.games_played)}</td>
            <td>${escapeHtml(stat.goals)}</td>
            <td>${escapeHtml(stat.assists)}</td>
            <td>${escapeHtml(stat.own_goals)}</td>
        </tr>
    `).join('');
    const streakRows = profile.alltime_personal_stats.streaks.map(streak => `
        <div class="profile-stat-row">
            <span>${escapeHtml(streak.label)}</span>
            <strong>${escapeHtml(streak.count)}${streak.start_date ? ` (${escapeHtml(streak.start_date)} – ${escapeHtml(streak.end_date)})` : ''}</strong>
        </div>
    `).join('');
    const recordRows = profile.alltime_personal_stats.single_game_records.map(record => `
        <div class="profile-stat-row">
            <span>${escapeHtml(record.label)}</span>
            <strong>${escapeHtml(record.value)}${record.date ? ` (${escapeHtml(record.date)})` : ''}</strong>
        </div>
    `).join('');
    const totalCards = profile.alltime_personal_stats.totals.map(stat => `
        <div class="profile-total-card">
            <span>${escapeHtml(stat.label)}</span>
            <strong>${escapeHtml(stat.value)}${escapeHtml(stat.suffix || '')}</strong>
        </div>
    `).join('');
    const lastGameRows = profile.last_games.map(game => `
        <tr>
            <td>${escapeHtml(game.date)}</td>
            <td>${escapeHtml(game.score_corn)} : ${escapeHtml(game.score_tomato)}</td>
            <td>${escapeHtml(game.squad)}</td>
            <td>${escapeHtml(game.result)}</td>
            <td>${escapeHtml(game.goals)}</td>
            <td>${escapeHtml(game.assists)}</td>
            <td>${escapeHtml(game.own_goals)}</td>
        </tr>
    `).join('');

    content.innerHTML = `
        <section class="profile-section">
            <h2 class="section-title">📈 Статистика по сезонам</h2>
            ${profile.season_stats.length ? `
                <div class="table-responsive">
                    <table class="stat-table">
                        <thead><tr><th>Сезон</th><th>Игры</th><th>Голы</th><th>Асисты</th><th>Автоголы</th></tr></thead>
                        <tbody>${seasonRows}</tbody>
                    </table>
                </div>` : '<div class="loading">Статистики по сезонам пока нет</div>'}
        </section>
        <section class="profile-section">
            <h2 class="section-title">📊 Личная статистика за все время</h2>
            <h3 class="profile-subtitle">Серии</h3>
            <div class="profile-stat-list">${streakRows}</div>
            <h3 class="profile-subtitle">Рекорды за один матч</h3>
            <div class="profile-stat-list">${recordRows}</div>
            <h3 class="profile-subtitle">Итоги</h3>
            <div class="profile-total-grid">${totalCards}</div>
        </section>
        <section class="profile-section">
            <h2 class="section-title">📜 Последние игры</h2>
            ${profile.last_games.length ? `
                <div class="table-responsive">
                    <table class="stat-table profile-games-table">
                        <thead><tr><th>Дата</th><th>Счет</th><th>Команда</th><th>Результат</th><th>Голы</th><th>Асисты</th><th>Автоголы</th></tr></thead>
                        <tbody>${lastGameRows}</tbody>
                    </table>
                </div>` : '<div class="loading">Последних игр пока нет</div>'}
        </section>`;
}

// Fire-and-forget: tell the server someone opened the app (shows up in Railway logs)
function logAppOpen() {
    try {
        fetch('/api/app-opened', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            keepalive: true,
            body: JSON.stringify({
                source: openedInTelegram ? 'telegram' : 'browser',
                telegram_id: openedInTelegram ? user.id : null,
                first_name: openedInTelegram ? user.first_name : null,
                last_name: openedInTelegram ? user.last_name : null,
                username: openedInTelegram ? user.username : null,
                platform: webApp.platform,
                version: webApp.version,
            }),
        }).catch(() => {});
    } catch (e) {
        // Logging must never break the app
    }
}

async function loadPlayerData() {
    try {
        const response = await fetch(`/api/player/${user.id}`);
        if (!response.ok) throw new Error('Failed to load player data');
        
        const data = await response.json();
        if (data.success) {
            currentPlayerData = data.player;
            updatePlayerDisplay(data.player, data.stats, data.season_stats, data.current_year, data.attendance_streak);
            updateBalance(data.balance);
            await loadPerformance();
        }
    } catch (error) {
        console.error('Error loading player data:', error);
        document.getElementById('player-greeting').textContent = 'Ошибка загрузки';
    }
}

async function loadPerformance() {
    if (!currentPlayerData) return;
    
    try {
        const response = await fetch(`/api/player/${currentPlayerData.id}/last-games-performance`);
        if (!response.ok) throw new Error('Failed to load performance');
        
        const data = await response.json();
        if (data.success) {
            displayPerformance(data.performance);
        }
    } catch (error) {
        console.error('Error loading performance:', error);
    }
}

function displayPerformance(performance) {
    const container = document.getElementById('performance-squares');
    container.innerHTML = '';
    
    for (const result of performance) {
        const square = document.createElement('div');
        square.className = 'performance-square';
        square.textContent = result;
        
        if (result === 'W') {
            square.classList.add('win');
        } else if (result === 'D') {
            square.classList.add('draw');
        } else if (result === 'L') {
            square.classList.add('loss');
        }
        
        container.appendChild(square);
    }
}

function updatePlayerDisplay(player, stats, season_stats, current_year, attendanceStreak) {
    // Get display name (prefer friendly name)
    const displayName = `${player.friendly_first_name || player.first_name} ${player.friendly_last_name || player.last_name}`;
    
    document.getElementById('player-greeting').textContent = `Привет, ${displayName}`;
    const attendanceStreakElement = document.getElementById('attendance-streak');
    attendanceStreakElement.hidden = !attendanceStreak;
    if (attendanceStreak) {
        document.getElementById('attendance-streak-label').textContent = attendanceStreak.played
            ? 'Игр сыграно подряд:'
            : 'Пропустил игр подряд:';
        document.getElementById('attendance-streak-count').textContent = attendanceStreak.count;
    }
    document.getElementById('season-header').textContent = `Сезон ${current_year}`;
    document.getElementById('season-games').textContent = season_stats.games_played;
    document.getElementById('season-goals').textContent = season_stats.goals;
    document.getElementById('season-assists').textContent = season_stats.assists;
    document.getElementById('season-own-goals').textContent = season_stats.own_goals;
    
    // Update other screens with player name
    document.getElementById('alltime-stats-header').textContent = displayName;
    document.getElementById('season-stats-player-name').textContent = displayName;
    document.getElementById('balance-name').textContent = displayName;
    
    // Load detailed stats
    loadAlltimeStats();
    loadSeasonStats();
    loadPersonalStats();
}

function updateBalance(balance) {
    const balanceElement = document.getElementById('balance-value');
    let sign = balance >= 0 ? '+' : '';
    let colorClass = balance >= 0 ? 'positive' : 'negative';
    balanceElement.innerHTML = `<span class="${colorClass}">${sign}${balance} р.</span>`;
}

async function loadSquadList() {
    try {
        const response = await fetch(`/api/next-matchday-squad/${user.id}`);
        if (!response.ok) throw new Error('Failed to load squad');
        
        const data = await response.json();
        if (data.success) {
            displaySquadList(data.squad_add, data.squad_chair, data.squad_maybe, data.squad_remove);
            document.getElementById('next-matchday-date').textContent = `📋 Следующая игра 🗓️ ${data.next_matchday_date}`;
        }
    } catch (error) {
        console.error('Error loading squad:', error);
    }
}

function displaySquadList(squadAdd, squadChair, squadMaybe, squadRemove) {
    const squadList = document.getElementById('squad-list');
    let html = '';
    
    // Display 12 numbered slots for "add" registration type
    const slotCount = 12;
    const numberEmojis = ['0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
    
    function getNumberDisplay(num) {
        // num is 1-12, display as 01-12 with emojis
        const firstDigit = Math.floor(num / 10);
        const secondDigit = num % 10;
        return numberEmojis[firstDigit] + numberEmojis[secondDigit];
    }

    function formatTimeStamp(timestamp) {
        if (!timestamp) return '';
        const parsed = new Date(timestamp);
        if (Number.isNaN(parsed.getTime())) {
            return timestamp;
        }

        const day = String(parsed.getDate()).padStart(2, '0');
        const monthNames = ['Янв', 'Фев', 'Мар', 'Апр', 'Мая', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
        const month = monthNames[parsed.getMonth()];
        const hours = String(parsed.getHours()).padStart(2, '0');
        const minutes = String(parsed.getMinutes()).padStart(2, '0');
        return `${day} ${month}, ${hours}:${minutes}`;
    }
    
    for (let i = 0; i < slotCount; i++) {
        const player = squadAdd[i];
        const slotNumber = getNumberDisplay(i + 1);
        
        const isCurrentUser = player && player.is_current_user;
        const borderClass = isCurrentUser ? 'current-user' : '';
        
        if (player) {
            const displayName = `${player.friendly_first_name} ${player.friendly_last_name}`;
            const squadEmoji = player.squad_emoji || '';
            html += `
                <div class="squad-slot ${borderClass}">
                    <div class="slot-number">${slotNumber}</div>
                    <div class="slot-content">
                        ${squadEmoji ? '<span class="squad-emoji">' + squadEmoji + '</span>' : ''}
                        ${playerLink(displayName, player.id)}
                        <span class="timestamp">${formatTimeStamp(player.time_stamp)}</span>
                    </div>
                </div>
            `;
        } else {
            html += `
                <div class="squad-slot empty">
                    <div class="slot-number">${slotNumber}</div>
                    <div class="slot-content">
                        <span class="player-name">—</span>
                    </div>
                </div>
            `;
        }
    }
    
    // Display chair players if any
    if (squadChair && squadChair.length > 0) {
        for (const player of squadChair) {
            const displayName = `${player.friendly_first_name} ${player.friendly_last_name}`;
            const isCurrentUser = player.is_current_user;
            const borderClass = isCurrentUser ? 'current-user' : '';
            html += `
                <div class="squad-slot other-category ${borderClass}">
                    <div class="slot-emoji">🪑</div>
                    <div class="slot-content">
                        ${playerLink(displayName, player.id)}
                        <span class="timestamp">${formatTimeStamp(player.time_stamp)}</span>
                    </div>
                </div>
            `;
        }
    }
    
    // Display maybe players if any
    if (squadMaybe && squadMaybe.length > 0) {
        for (const player of squadMaybe) {
            const displayName = `${player.friendly_first_name} ${player.friendly_last_name}`;
            const isCurrentUser = player.is_current_user;
            const borderClass = isCurrentUser ? 'current-user' : '';
            html += `
                <div class="squad-slot other-category ${borderClass}">
                    <div class="slot-emoji">❓</div>
                    <div class="slot-content">
                        ${playerLink(displayName, player.id)}
                        <span class="timestamp">${formatTimeStamp(player.time_stamp) || ''}</span>
                    </div>
                </div>
            `;
        }
    }
    
    // Display remove players if any
    if (squadRemove && squadRemove.length > 0) {
        for (const player of squadRemove) {
            const displayName = `${player.friendly_first_name} ${player.friendly_last_name}`;
            const isCurrentUser = player.is_current_user;
            const borderClass = isCurrentUser ? 'current-user' : '';
            html += `
                <div class="squad-slot other-category ${borderClass}">
                    <div class="slot-emoji">❌</div>
                    <div class="slot-content">
                        ${playerLink(displayName, player.id)}
                        <span class="timestamp">${formatTimeStamp(player.time_stamp) || ''}</span>
                    </div>
                </div>
            `;
        }
    }
    
    if (!squadAdd || squadAdd.length === 0) {
        html = '<div class="loading">На данный момент никто не зарегистрирован</div>';
    }
    
    squadList.innerHTML = html;
}

async function loadAlltimeStats() {
    if (!currentPlayerData) return;
    
    try {
        const response = await fetch(`/api/player/${user.id}`);
        const data = await response.json();
        
        if (data.success) {
            const stats = data.stats;
            document.getElementById('alltime-games').textContent = stats.games_played;
            document.getElementById('alltime-goals').textContent = stats.goals;
            document.getElementById('alltime-assists').textContent = stats.assists;
            document.getElementById('alltime-own-goals').textContent = stats.own_goals;
            document.getElementById('total-games-for-corn').textContent = stats.games_for_corn;
            document.getElementById('total-games-for-tomato').textContent = stats.games_for_tomato;
        }
        
        // Load streaks
        const streaksResponse = await fetch(`/api/player/${currentPlayerData.id}/streaks`);
        const streaksData = await streaksResponse.json();
        
        if (streaksData.success) {
            document.getElementById('win-streak').textContent = streaksData.win_streak;
            document.getElementById('loss-streak').textContent = streaksData.loss_streak;
        }
    } catch (error) {
        console.error('Error loading alltime stats:', error);
    }
}

async function loadSeasonStats() {
    try {
        const response = await fetch('/api/current-season-stats');
        const data = await response.json();
        
        if (data.success) {
            // Update season score
            document.getElementById('corn-wins').textContent = data.season_score.corn_wins;
            document.getElementById('draws').textContent = data.season_score.draws;
            document.getElementById('tomato-wins').textContent = data.season_score.tomato_wins;
            
            // Update header with current year
            document.getElementById('season-stats-name').textContent = `📈 Статистика сезона ${data.year}`;
            
            // Update player stats table
            const tbody = document.getElementById('season-stats-body');
            tbody.innerHTML = data.players.map(player => `
                <tr>
                    <td>${player.rank}</td>
                    <td>${playerLink(`${player.first_name} ${player.last_name}`, player.player_id)}</td>
                    <td>${player.games_played}</td>
                    <td>${player.goals}</td>
                    <td>${player.assists}</td>
                    <td>${player.own_goals}</td>
                </tr>
            `).join('');
        }
    } catch (error) {
        console.error('Error loading season stats:', error);
    }
}

async function loadPersonalStats() {
    if (!currentPlayerData) return;
    
    const content = document.getElementById('personal-stats-content');
    
    try {
        const response = await fetch(`/api/player/${user.id}`);
        const data = await response.json();
        
        if (data.success) {
            const stats = data.stats;
            content.innerHTML = `
                <h2 class="section-title">📊 Основная статистика</h2>
                <div class="stats-grid">
                    <div class="stat-item">
                        <div class="stat-label">Всего игр</div>
                        <div class="stat-value">${stats.games_played}</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-label">Всего голов</div>
                        <div class="stat-value">${stats.goals}</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-label">Всего асистов</div>
                        <div class="stat-value">${stats.assists}</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-label">Автоголы</div>
                        <div class="stat-value">${stats.own_goals}</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-label">За Кукурузу</div>
                        <div class="stat-value">${stats.games_for_corn}</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-label">За Помидор</div>
                        <div class="stat-value">${stats.games_for_tomato}</div>
                    </div>
                </div>
            `;
        }
    } catch (error) {
        console.error('Error loading personal stats:', error);
        content.innerHTML = '<div class="error">Ошибка при загрузке статистики</div>';
    }
}

function formatMoney(amount, withSign = false) {
    const sign = withSign && amount > 0 ? '+' : '';
    return `${sign}${amount} р.`;
}

function moneyClass(amount) {
    return amount > 0 ? 'positive' : amount < 0 ? 'negative' : 'neutral';
}

async function loadBalanceData() {
    if (!currentPlayerData) return;

    const amountItem = document.getElementById('balance-amount-item');
    const content = document.getElementById('balance-history-content');
    content.innerHTML = '<div class="loading">Загрузка...</div>';

    try {
        const response = await fetch(`/api/player/${currentPlayerData.id}/balance`);
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Failed to load balance');

        const balanceAmount = data.balance || 0;
        amountItem.classList.remove('positive', 'negative', 'neutral');
        amountItem.classList.add(moneyClass(balanceAmount));
        document.getElementById('balance-amount').textContent = formatMoney(balanceAmount, true);
        document.getElementById('balance-total-paid').textContent = formatMoney(data.total_paid || 0);

        if (!data.history || data.history.length === 0) {
            content.innerHTML = '<div class="loading">Платежей пока нет</div>';
            return;
        }

        let html = `<div class="table-responsive"><table class="stat-table balance-table"><thead><tr>
            <th>Дата</th><th>Сдал</th><th>Изменение баланса</th><th>Баланс на дату</th>
        </tr></thead><tbody>`;
        data.history.forEach(item => {
            html += `<tr>
                <td class="date-col">${item.date || '—'}</td>
                <td>${formatMoney(item.money_given)}</td>
                <td class="${moneyClass(item.balance_change)}">${formatMoney(item.balance_change, true)}</td>
                <td class="${moneyClass(item.balance_by_date)}">${formatMoney(item.balance_by_date, true)}</td>
            </tr>`;
        });
        html += '</tbody></table></div>';
        content.innerHTML = html;
    } catch (error) {
        console.error('Error loading balance:', error);
        content.innerHTML = '<div class="error">Ошибка при загрузке баланса</div>';
    }
}

async function registerAction(action) {
    try {
        const response = await fetch('/api/register-player-action', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                telegram_id: user.id,
                action: action
            })
        });
        
        const data = await response.json();
        
        if (data.success) {
            // Show success message
            alert('Эта кнопка пока не работает ❌');
            // Reload squad list
            loadSquadList();
        } else {
            alert('❌ Ошибка: ' + (data.error || 'Неизвестная ошибка'));
        }
    } catch (error) {
        console.error('Error registering action:', error);
        alert('❌ Ошибка при регистрации');
    }
}

function showScreen(screenId) {
    // Hide all screens
    document.querySelectorAll('.screen').forEach(screen => {
        screen.classList.remove('active');
    });
    
    // Show selected screen
    document.getElementById(screenId).classList.add('active');

    // All screens share the same document scroll, so reset it —
    // otherwise the new screen opens at the previous screen's scroll offset
    window.scrollTo(0, 0);

    // Load data for specific screens
    if (screenId === 'balance-screen') {
        loadBalanceData();
    } else if (screenId === 'season-stats-screen') {
        loadSeasonStats();
    } else if (screenId === 'alltime-stats-screen') {
        loadAlltimeStatsTable();
    } else if (screenId === 'games-log-screen') {
        loadGamesLog();
    } else if (screenId === 'records-screen') {
        loadRecords();
    } else if (screenId === 'seasons-history-screen') {
        loadSeasonsHistory();
    } else if (screenId === 'golden-vaupshas-screen') {
        loadGoldenVaupshas();
    }
}

// ---------- Golden Vaupshas awards screen ----------

async function loadGoldenVaupshas() {
    const content = document.getElementById('golden-vaupshas-content');
    if (goldenVaupshasAwards) {
        renderGoldenVaupshas();
        return;
    }

    try {
        const response = await fetch('/static/golden_vaupshas.json');
        if (!response.ok) throw new Error('Failed to load Golden Vaupshas awards');
        goldenVaupshasAwards = await response.json();
        renderGoldenVaupshas();
    } catch (error) {
        console.error('Error loading Golden Vaupshas awards:', error);
        content.innerHTML = '<div class="error">Ошибка при загрузке истории наград</div>';
    }
}

function setGoldenVaupshasView(view) {
    goldenVaupshasView = view;
    document.querySelectorAll('.awards-view-button').forEach(button => {
        const selected = button.getAttribute('onclick').includes(`'${view}'`);
        button.classList.toggle('active', selected);
        button.setAttribute('aria-pressed', String(selected));
    });
    if (goldenVaupshasAwards) renderGoldenVaupshas();
}

function renderGoldenVaupshas() {
    const content = document.getElementById('golden-vaupshas-content');
    const years = [...new Set(Object.values(goldenVaupshasAwards).flatMap(winners => Object.keys(winners)))]
        .sort((left, right) => Number(right) - Number(left));
    document.getElementById('golden-vaupshas-header').textContent = `История наград: ${years.length} сезонов`;

    if (years.length === 0) {
        content.innerHTML = '<div class="loading">Наград пока нет</div>';
        return;
    }

    if (goldenVaupshasView === 'category') {
        content.innerHTML = Object.entries(goldenVaupshasAwards).map(([category, winners]) => {
            const rows = years.map(year => {
                const winner = winners[year];
                if (!winner || (Array.isArray(winner) && winner.length === 0)) return '';
                const names = Array.isArray(winner) ? winner : [winner];
                return `<div class="award-season-row">
                    <div class="award-category">${escapeHtml(year)}</div>
                    <div class="award-winners">${names.map(name => playerLink(name)).join('<span class="award-tie"> · </span>')}</div>
                </div>`;
            }).join('');
            if (!rows) return '';
            return `<section class="awards-category">
                <h2 class="awards-category-title">${escapeHtml(category)}</h2>
                <div class="awards-category-list">${rows}</div>
            </section>`;
        }).join('');
        return;
    }

    content.innerHTML = years.map(year => {
        const awardRows = Object.entries(goldenVaupshasAwards).map(([category, winners]) => {
            const winner = winners[year];
            if (!winner || (Array.isArray(winner) && winner.length === 0)) return '';
            const names = Array.isArray(winner) ? winner : [winner];
            return `<div class="award-row">
                <div class="award-category">${escapeHtml(category)}</div>
                <div class="award-winners">${names.map(name => playerLink(name)).join('<span class="award-tie"> · </span>')}</div>
            </div>`;
        }).join('');
        return `<section class="awards-year">
            <h2 class="awards-year-title">${escapeHtml(year)}</h2>
            <div class="awards-list">${awardRows}</div>
        </section>`;
    }).join('');
}

// ---------- Seasons history screen ----------

function formatSeasonLeader(leader) {
    if (!leader) return '—';
    return `${playerNamesAsLinks(leader.names)} (${escapeHtml(leader.value)})`;
}

async function loadSeasonsHistory() {
    const content = document.getElementById('seasons-history-content');
    try {
        const response = await fetch('/api/seasons-history');
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Failed to load seasons history');

        document.getElementById('seasons-history-header').textContent = `Всего сезонов: ${data.seasons.length}`;

        if (data.seasons.length === 0) {
            content.innerHTML = '<div class="loading">Сезонов пока нет</div>';
            return;
        }

        let html = `<div class="table-responsive"><table class="stat-table seasons-history-table"><thead><tr>
            <th>Сезон</th><th class="center-col">Победитель</th><th>Лучший бомбардир</th><th>Лучший ассистент</th><th>Больше всех автоголов</th><th>Больше всех игр</th><th class="center-col">Отменено игр</th>
        </tr></thead><tbody>`;
        data.seasons.forEach(season => {
            const inProgress = season.year === data.current_year;
            const cornScore = season.corn_wins > season.tomato_wins ? `<b>${season.corn_wins}</b>` : season.corn_wins;
            const tomatoScore = season.tomato_wins > season.corn_wins ? `<b>${season.tomato_wins}</b>` : season.tomato_wins;
            const winner = season.winner_emoji || '🤝';
            const draws = season.draws ? `<div class="season-draws">ничьих: ${season.draws}</div>` : '';
            const hasResults = season.corn_wins + season.tomato_wins + season.draws > 0;
            const winnerCell = hasResults ? `
                    <div class="season-winner">${winner}</div>
                    <div class="season-score">🌽&nbsp;${cornScore}&nbsp;:&nbsp;${tomatoScore}&nbsp;🍅</div>
                    ${draws}` : '—<div class="season-draws">нет данных</div>';
            html += `<tr>
                <td class="year-col">${season.year}${inProgress ? '<div class="season-draws">идёт</div>' : ''}</td>
                <td class="center-col winner-col">${winnerCell}</td>
                <td>${formatSeasonLeader(season.top_scorer)}</td>
                <td>${formatSeasonLeader(season.top_assistant)}</td>
                <td>${formatSeasonLeader(season.top_own_goal_scorer)}</td>
                <td>${formatSeasonLeader(season.top_games_player)}</td>
                <td class="center-col">${season.cancelled}</td>
            </tr>`;
        });
        html += '</tbody></table></div>';
        content.innerHTML = html;
    } catch (error) {
        console.error('Error loading seasons history:', error);
        content.innerHTML = '<div class="error">Ошибка при загрузке истории сезонов</div>';
    }
}

// ---------- Records screen ----------

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
}

const RECORD_GROUPS = [
    { id: 'streaks', title: 'Серии', icon: '🔥' },
    { id: 'goals', title: 'Голы и асисты', icon: '⚽️' },
    { id: 'players', title: 'Игроки', icon: '👥' },
    { id: 'games', title: 'Игры', icon: '🏟️' },
];

function recordGroupOf(section) {
    const first = section.items[0];
    const title = section.title.toLowerCase();
    if (title.includes('серии') || title.includes('подряд')) return 'streaks';
    if (first && first.type === 'game') return 'games';
    if (title.includes('гол') || title.includes('асист')) return 'goals';
    return 'players';
}

function recordSectionIcon(section) {
    const title = section.title.toLowerCase();
    if (title.includes('поражен')) return '💔';
    if (title.includes('победн')) return '🏆';
    if (title.includes('без пропуск')) return '🔁';
    if (title.includes('автогол')) return '🙈';
    if (title.includes('асист')) return '🎯';
    if (title.includes('процент побед')) return '📈';
    if (title.includes('кукуруз')) return '🌽';
    if (title.includes('помидор')) return '🍅';
    if (title.includes('разгромн')) return '💥';
    if (title.includes('количеством голов')) return '🥅';
    if (title.includes('пары')) return '🤝';
    if (title.includes('средние')) return '📊';
    const first = section.items[0];
    return (first && first.emoji) || '🏅';
}

function formatRecordValue(value, unit) {
    if (unit === '%') return `${value}<span class="record-unit">%</span>`;
    if (unit) return `${value}<span class="record-unit">${escapeHtml(unit)}</span>`;
    return `${value}`;
}

// Competition ranking: equal values share a place (1, 1, 3...)
function recordRanks(items) {
    const ranks = [];
    items.forEach((item, i) => {
        const same = i > 0 && items[i - 1].value === item.value;
        ranks.push(same ? ranks[i - 1] : i + 1);
    });
    return ranks;
}

function recordRankBadge(rank) {
    const cls = rank <= 3 ? ` rank-${rank}` : '';
    return `<div class="record-rank${cls}">${rank}</div>`;
}

function renderPlayerRecord(item, rank, maxValue, currentName) {
    const isMe = currentName && item.name === currentName;
    const bar = item.unit === '%'
        ? `<div class="record-bar"><span style="width:${Math.min(item.value, 100)}%"></span></div>`
        : (maxValue > 0 ? `<div class="record-bar subtle"><span style="width:${(item.value / maxValue) * 100}%"></span></div>` : '');
    return `
        <div class="record-row${rank === 1 ? ' leader' : ''}${isMe ? ' me' : ''}">
            ${recordRankBadge(rank)}
            <div class="record-main">
                <div class="record-name">${playerLink(item.name, item.player_id)}</div>
                ${item.detail ? `<div class="record-detail">${escapeHtml(item.detail)}</div>` : ''}
                ${bar}
            </div>
            <div class="record-value">${formatRecordValue(item.value, item.unit)}</div>
        </div>`;
}

function renderPairRecord(item, rank, currentName) {
    const isMe = currentName && item.names.includes(currentName);
    return `
        <div class="record-row${rank === 1 ? ' leader' : ''}${isMe ? ' me' : ''}">
            ${recordRankBadge(rank)}
            <div class="record-main">
                <div class="record-name record-pair">
                    <span class="record-team">${escapeHtml(item.emoji)}</span>
                    <span>${playerLink(item.names[0], item.player_ids?.[0])}</span>
                    <span class="record-plus">+</span>
                    <span>${playerLink(item.names[1], item.player_ids?.[1])}</span>
                </div>
            </div>
            <div class="record-value">${formatRecordValue(item.value, item.unit)}</div>
        </div>`;
}

function renderGameRecord(item, rank) {
    const cornWin = item.score_corn > item.score_tomato;
    const tomatoWin = item.score_tomato > item.score_corn;
    return `
        <div class="record-row record-game${rank === 1 ? ' leader' : ''}">
            ${recordRankBadge(rank)}
            <div class="record-main">
                <div class="record-name">${escapeHtml(item.date)}</div>
                ${item.detail ? `<div class="record-detail">${escapeHtml(item.detail)}</div>` : ''}
            </div>
            <div class="record-scoreboard">
                <span class="team">🌽</span>
                <span class="goals${cornWin ? ' win' : ''}">${item.score_corn}</span>
                <span class="sep">:</span>
                <span class="goals${tomatoWin ? ' win' : ''}">${item.score_tomato}</span>
                <span class="team">🍅</span>
            </div>
        </div>`;
}

function renderStatTiles(items) {
    return `<div class="record-tiles">${items.map(item => `
        <div class="record-tile">
            <div class="record-tile-icon">${escapeHtml(item.emoji)}</div>
            <div class="record-tile-value">${escapeHtml(item.value)}</div>
            <div class="record-tile-label">${escapeHtml(item.label)}</div>
        </div>`).join('')}</div>`;
}

function renderRecordSection(section, currentName) {
    const items = section.items;
    const isLive = section.title.toLowerCase().startsWith('активные');
    let body;

    if (items.length === 0) {
        body = '<div class="record-empty">Пока нет данных</div>';
    } else if (items.every(item => item.type === 'stat')) {
        body = renderStatTiles(items);
    } else {
        // Game records are ranked by position, others by their value
        const ranks = items[0].type === 'game' ? items.map((_, i) => i + 1) : recordRanks(items);
        const numeric = items.filter(item => item.type === 'player' && typeof item.value === 'number');
        const maxValue = numeric.length ? Math.max(...numeric.map(item => item.value)) : 0;
        body = items.map((item, i) => {
            if (item.type === 'player') return renderPlayerRecord(item, ranks[i], maxValue, currentName);
            if (item.type === 'pair') return renderPairRecord(item, ranks[i], currentName);
            if (item.type === 'game') return renderGameRecord(item, ranks[i]);
            if (item.type === 'stat') return renderStatTiles([item]);
            return `<div class="record-row"><div class="record-main">${escapeHtml(item.text)}</div></div>`;
        }).join('');
    }

    return `
        <section class="record-card">
            <div class="record-card-header">
                <span class="record-card-icon">${recordSectionIcon(section)}</span>
                <h3 class="record-card-title">${escapeHtml(section.title)}</h3>
                ${isLive ? '<span class="record-live">LIVE</span>' : ''}
            </div>
            <div class="record-list">${body}</div>
        </section>`;
}

async function loadRecords() {
    const content = document.getElementById('records-content');
    if (!content.dataset.loaded) {
        content.innerHTML = '<div class="loading">Загрузка рекордов...</div>';
    }
    try {
        const response = await fetch('/api/records');
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Failed to load records');

        const currentName = currentPlayerData
            ? `${currentPlayerData.friendly_first_name || ''} ${currentPlayerData.friendly_last_name || ''}`.trim()
            : null;

        const summaryHtml = data.summary.length ? `
            <div class="record-summary">${data.summary.map(item => `
                <div class="record-summary-item">
                    <div class="record-summary-value">${escapeHtml(item.value ?? '—')}</div>
                    <div class="record-summary-label">${escapeHtml(item.label)}</div>
                </div>`).join('')}
            </div>` : '';

        const grouped = Object.fromEntries(RECORD_GROUPS.map(group => [group.id, []]));
        data.sections.forEach(section => grouped[recordGroupOf(section)].push(section));
        const groups = RECORD_GROUPS.filter(group => grouped[group.id].length);

        const chipsHtml = `<div class="record-chips">${groups.map(group =>
            `<button class="record-chip" onclick="scrollToRecordGroup('${group.id}')">${group.icon} ${group.title}</button>`
        ).join('')}</div>`;

        const groupsHtml = groups.map(group => `
            <div class="record-group" id="record-group-${group.id}">
                <h2 class="record-group-title">${group.icon} ${group.title}</h2>
                ${grouped[group.id].map(section => renderRecordSection(section, currentName)).join('')}
            </div>`).join('');

        content.innerHTML = summaryHtml + chipsHtml + groupsHtml;
        content.dataset.loaded = '1';
    } catch (error) {
        console.error('Error loading records:', error);
        content.innerHTML = '<div class="error">Ошибка при загрузке рекордов</div>';
    }
}

function scrollToRecordGroup(groupId) {
    const target = document.getElementById(`record-group-${groupId}`);
    if (!target) return;
    const header = document.querySelector('#records-screen .header');
    const offset = header ? header.offsetHeight + 8 : 0;
    window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
}

async function loadGamesLog() {
    const content = document.getElementById('games-log-content');
    try {
        const playerParam = currentPlayerData && currentPlayerData.id ? `?player_id=${currentPlayerData.id}` : '';
        const response = await fetch(`/api/games-log${playerParam}`);
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Failed to load games log');

        document.getElementById('games-log-header').textContent = `Всего игр: ${data.games.length}`;

        if (data.games.length === 0) {
            content.innerHTML = '<div class="loading">Игр пока нет</div>';
            return;
        }

        let html = `<div class="table-responsive"><table class="stat-table games-log-table"><thead><tr>
            <th>Дата</th><th class="team-col">Кукуруза</th><th class="score-col">Счёт</th><th class="team-col">Помидоры</th><th>Лучший бомбардир</th><th class="played-col">Я играл</th>
        </tr></thead><tbody>`;
        data.games.forEach(game => {
            const cornScore = game.score_corn > game.score_tomato ? `<b>${game.score_corn}</b>` : game.score_corn;
            const tomatoScore = game.score_tomato > game.score_corn ? `<b>${game.score_tomato}</b>` : game.score_tomato;
            const played = game.player_played ? `✅${game.player_squad_emoji ? ' ' + game.player_squad_emoji : ''}` : '—';
            html += `<tr${game.player_played ? ' class="player-played"' : ''}>
                <td class="date-col">${game.date}</td>
                <td class="team-col">🌽</td>
                <td class="score-col">${cornScore}&nbsp;:&nbsp;${tomatoScore}</td>
                <td class="team-col">🍅</td>
                <td>${game.top_scorers ? `${playerNamesAsLinks(game.top_scorers)} (${escapeHtml(game.top_goals)})` : '—'}</td>
                <td class="played-col">${played}</td>
            </tr>`;
        });
        html += '</tbody></table></div>';
        content.innerHTML = html;
    } catch (error) {
        console.error('Error loading games log:', error);
        content.innerHTML = '<div class="error">Ошибка при загрузке истории игр</div>';
    }
}

async function loadAlltimeStatsTable() {
    try {
        const response = await fetch('/api/alltime-stats');
        const data = await response.json();
        if (data.success) {
            // Header
            document.getElementById('alltime-stats-header').textContent =
                `Всего игр сыграно: ${data.stats_goals_games[0]}. Всего голов забито: ${data.stats_goals_games[1]}. Всего автоголов забито: ${data.stats_goals_games[2]}`;

            // Table
            const content = document.getElementById('alltime-stats-content');
            let html = `<div class="table-responsive"><table class="stat-table"><thead><tr>
                <th>N</th><th>Игрок</th><th>Игры</th><th>Голы</th><th>Асисты</th><th>Автоголы</th><th>Гол/Игра</th><th>Побед</th><th>% Побед</th>
            </tr></thead><tbody>`;
            data.stats.forEach((player, i) => {
                html += `<tr>
                    <td>${i+1}</td>
                    <td>${playerLink(`${player.first_name} ${player.last_name}`, player.player_id)}</td>
                    <td>${player.games_played}</td>
                    <td>${player.goals}</td>
                    <td>${player.assists}</td>
                    <td>${player.own_goals}</td>
                    <td>${player.avg_goals}</td>
                    <td>${player.wins}</td>
                    <td>${player.win_rate}%</td>
                </tr>`;
            });
            html += '</tbody></table></div>';
            content.innerHTML = html;
        }
    } catch (error) {
        console.error('Error loading alltime stats:', error);
        document.getElementById('alltime-stats-content').innerHTML = '<div class="error">Ошибка при загрузке статистики</div>';
    }
}