// Plain browser JavaScript, no build step. Kept deliberately small: this is the system under test.

const TOKEN_KEY = 'csqa.token';
const POLL_INTERVAL_MS = 500;
const MAX_POLL_DURATION_MS = 30_000;

const signInView = document.getElementById('sign-in-view');
const signInForm = document.getElementById('sign-in-form');
const signInMessage = document.getElementById('sign-in-message');
const dashboardView = document.getElementById('dashboard-view');
const dashboardMessage = document.getElementById('dashboard-message');
const vehicleList = document.getElementById('vehicle-list');
const signOutButton = document.getElementById('sign-out');
const cardTemplate = document.getElementById('vehicle-card-template');

class SessionExpiredError extends Error {}

const getToken = () => sessionStorage.getItem(TOKEN_KEY);
const setToken = (token) => sessionStorage.setItem(TOKEN_KEY, token);
const clearToken = () => sessionStorage.removeItem(TOKEN_KEY);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function api(path, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(path, { ...options, headers });
  if (response.status === 401 && path !== '/api/auth/login') {
    clearToken();
    showSignIn('Your session has expired. Please sign in again.');
    throw new SessionExpiredError();
  }

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { status: response.status, ok: response.ok, body };
}

function formatTimestamp(iso) {
  // Fixed UTC format so the UI is deterministic regardless of browser locale or time zone.
  return `${new Date(iso).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

function showSignIn(message = '') {
  dashboardView.hidden = true;
  signOutButton.hidden = true;
  vehicleList.replaceChildren();
  signInMessage.textContent = message;
  signInView.hidden = false;
}

async function showDashboard() {
  signInView.hidden = true;
  signOutButton.hidden = false;
  dashboardView.hidden = false;
  dashboardMessage.textContent = '';
  vehicleList.replaceChildren();

  try {
    const result = await api('/api/vehicles');
    if (!result.ok || !Array.isArray(result.body?.vehicles)) {
      dashboardMessage.textContent = "We couldn't load your vehicles. Please try again later.";
      return;
    }
    if (result.body.vehicles.length === 0) {
      dashboardMessage.textContent = 'No vehicles are linked to your account.';
      return;
    }
    for (const vehicle of result.body.vehicles) {
      const card = createCard(vehicle);
      vehicleList.append(card);
      await loadStatus(card, vehicle.vin);
    }
  } catch (error) {
    if (!(error instanceof SessionExpiredError)) {
      dashboardMessage.textContent = "We couldn't load your vehicles. Please try again later.";
    }
  }
}

function createCard(vehicle) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  const headingId = `vehicle-${vehicle.vin}-name`;
  card.dataset.vin = vehicle.vin;
  card.querySelector('article').setAttribute('aria-labelledby', headingId);
  card.querySelector('.nickname').id = headingId;
  card.querySelector('.nickname').textContent = vehicle.nickname;
  card.querySelector('.vin').textContent = `VIN ${vehicle.vin}`;
  card.querySelector('.refresh').addEventListener('click', () => refreshVehicle(card, vehicle.vin));
  return card;
}

async function loadStatus(card, vin) {
  const result = await api(`/api/vehicles/${encodeURIComponent(vin)}/status`);
  if (!result.ok || !result.body) {
    card.querySelector('.refresh-message').textContent = 'Status is currently unavailable.';
    return;
  }
  const status = result.body;
  card.querySelector('.connectivity').textContent = status.connectivity === 'ONLINE' ? 'Online' : 'Offline';
  card.querySelector('.battery').textContent = `${status.batteryPercent}%`;
  const time = card.querySelector('.last-updated');
  time.dateTime = status.lastUpdatedAt;
  time.textContent = formatTimestamp(status.lastUpdatedAt);
}

async function pollRefresh(refreshId) {
  const giveUpAt = Date.now() + MAX_POLL_DURATION_MS;
  while (Date.now() < giveUpAt) {
    await sleep(POLL_INTERVAL_MS);
    const result = await api(`/api/refresh/${encodeURIComponent(refreshId)}`);
    if (!result.ok || !result.body) throw new Error(`Refresh status request failed with ${result.status}`);
    if (result.body.state !== 'PENDING') return result.body;
  }
  return { state: 'TIMED_OUT' };
}

async function refreshVehicle(card, vin) {
  const button = card.querySelector('.refresh');
  const message = card.querySelector('.refresh-message');
  button.disabled = true;
  button.textContent = 'Refreshing…';
  message.textContent = 'Contacting your vehicle…';

  try {
    const started = await api(`/api/vehicles/${encodeURIComponent(vin)}/refresh`, { method: 'POST' });
    if (started.status === 503) {
      message.textContent = 'The service is temporarily unavailable. Please try again.';
      return;
    }
    if (!started.ok || !started.body?.refreshId) {
      message.textContent = 'The refresh could not be started. Please try again.';
      return;
    }

    const refresh = await pollRefresh(started.body.refreshId);
    switch (refresh.state) {
      case 'COMPLETED':
        await loadStatus(card, vin);
        message.textContent = 'Status updated.';
        break;
      case 'FAILED':
        message.textContent = 'Your vehicle appears to be offline. Please try again later.';
        break;
      case 'TIMED_OUT':
        message.textContent = 'Your vehicle did not respond in time. Please try again.';
        break;
      default:
        message.textContent = 'Something went wrong. Please try again.';
    }
  } catch (error) {
    if (!(error instanceof SessionExpiredError)) {
      message.textContent = 'Something went wrong. Please try again.';
    }
  } finally {
    button.disabled = false;
    button.textContent = 'Refresh status';
  }
}

signInForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  signInMessage.textContent = '';
  const username = signInForm.elements.username.value.trim();
  const password = signInForm.elements.password.value;
  if (!username || !password) {
    signInMessage.textContent = 'Enter your username and password.';
    return;
  }

  try {
    const result = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    if (result.status === 401) {
      signInMessage.textContent = 'Incorrect username or password.';
      return;
    }
    if (!result.ok || !result.body?.token) {
      signInMessage.textContent = 'Sign-in is unavailable. Please try again later.';
      return;
    }
    setToken(result.body.token);
    signInForm.reset();
    await showDashboard();
  } catch {
    signInMessage.textContent = 'Sign-in is unavailable. Please try again later.';
  }
});

signOutButton.addEventListener('click', () => {
  clearToken();
  showSignIn('You have signed out.');
});

if (getToken()) {
  showDashboard();
} else {
  showSignIn();
}
