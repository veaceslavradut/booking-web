import { useEffect, useState, type SyntheticEvent } from 'react';
import './App.css';
import { graphqlRequest, GraphQLRequestError } from './graphql';

type Role = 'ADMIN' | 'STAFF' | 'CUSTOMER';
interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  createdAt: string;
}
interface AuthPayload {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}
interface Service {
  id: string;
  name: string;
  description?: string;
  durationMinutes: number;
  price: number;
  active: boolean;
}
interface Staff {
  id: string;
  fullName: string;
  active: boolean;
  services: { id: string; name: string; durationMinutes: number }[];
  workingHours: { dayOfWeek: string; startTime: string; endTime: string }[];
}

const TOKEN_KEY = 'booking.accessToken';
const EXPIRES_AT_KEY = 'booking.accessTokenExpiresAt';

function formField(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

function getStoredToken() {
  const token = localStorage.getItem(TOKEN_KEY);
  const expiresAt = Number(localStorage.getItem(EXPIRES_AT_KEY) ?? 0);
  if (!token || !expiresAt || expiresAt <= Date.now()) {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EXPIRES_AT_KEY);
    return '';
  }
  return token;
}

export function App() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [accessToken, setAccessToken] = useState(getStoredToken);
  const [user, setUser] = useState<User | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    graphqlRequest<{ services: { items: Service[] } }>(
      `query { services { items { id name description durationMinutes price active } } }`,
    )
      .then((data) => {
        setServices(data.services.items);
        setError('');
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'Could not load services');
      });

    graphqlRequest<{ staff: { items: Staff[] } }>(
      `query { staff { items { id fullName active services { id name durationMinutes } workingHours { dayOfWeek startTime endTime } } } }`,
    )
      .then((data) => {
        setStaff(data.staff.items);
        setError('');
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'Could not load staff');
      });
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    graphqlRequest<{ me: User | null }>(
      `query Me { me { id email fullName role createdAt } }`,
      undefined,
      accessToken,
    )
      .then((data) => {
        if (!data.me) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(EXPIRES_AT_KEY);
          setAccessToken('');
          setUser(null);
          return;
        }
        setUser(data.me);
      })
      .catch((caught: unknown) => {
        if (caught instanceof GraphQLRequestError && caught.status === 401) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(EXPIRES_AT_KEY);
          setAccessToken('');
          setUser(null);
        } else {
          setError('Could not verify your session. Please try again.');
        }
      });
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) return;
    const expiresAt = Number(localStorage.getItem(EXPIRES_AT_KEY) ?? 0);
    const timeout = Math.max(0, expiresAt - Date.now());
    const timer = window.setTimeout(() => {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(EXPIRES_AT_KEY);
      setAccessToken('');
      setUser(null);
    }, timeout);
    return () => {
      window.clearTimeout(timer);
    };
  }, [accessToken]);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      if (mode === 'login') {
        const data = await graphqlRequest<{ login: AuthPayload }>(
          `mutation Login($input: LoginInput!) { login(input: $input) { accessToken tokenType expiresIn } }`,
          { input: { email: formField(form, 'email'), password: formField(form, 'password') } },
        );
        localStorage.setItem(TOKEN_KEY, data.login.accessToken);
        localStorage.setItem(EXPIRES_AT_KEY, String(Date.now() + data.login.expiresIn * 1000));
        setAccessToken(data.login.accessToken);
      } else {
        await graphqlRequest<{ register: User }>(
          `mutation Register($input: RegisterInput!) { register(input: $input) { id email fullName role createdAt } }`,
          {
            input: {
              email: formField(form, 'email'),
              password: formField(form, 'password'),
              fullName: formField(form, 'fullName'),
            },
          },
        );
        setMode('login');
        setError('Account created. Sign in to continue.');
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EXPIRES_AT_KEY);
    setAccessToken('');
    setUser(null);
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <h1>booking-web</h1>
          <p>Book beauty and wellness services</p>
        </div>
        {user ? (
          <div className="user-menu">
            <span>{user.fullName}</span>
            <span className="role">{user.role}</span>
            <button type="button" onClick={logout}>
              Sign out
            </button>
          </div>
        ) : (
          <span className="role">Guest</span>
        )}
      </header>

      {!user && (
        <section className="auth-card compact">
          <div className="tabs">
            <button
              type="button"
              className={mode === 'login' ? 'active' : ''}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'active' : ''}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Register
            </button>
          </div>
          {error && <p className={error.startsWith('Account created') ? '' : 'error'}>{error}</p>}
          <form
            onSubmit={(event) => {
              void submit(event);
            }}
          >
            {mode === 'register' && (
              <label>
                Full name
                <input name="fullName" required maxLength={100} />
              </label>
            )}
            <label>
              Email
              <input name="email" type="email" required maxLength={254} />
            </label>
            <label>
              Password
              <input name="password" type="password" required minLength={8} maxLength={72} />
            </label>
            <button type="submit" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>
        </section>
      )}

      {error && user && <p className="error app-error">{error}</p>}

      <section>
        <div className="section-heading">
          <div>
            <span className="eyebrow">Catalog</span>
            <h2>Services</h2>
          </div>
          <span>{services.length} available</span>
        </div>
        <div className="card-grid">
          {services.map((service) => (
            <article className="catalog-card" key={service.id}>
              <div className="card-top">
                <span className="status">Available</span>
                <strong>{service.price.toFixed(2)} EUR</strong>
              </div>
              <h3>{service.name}</h3>
              <p>
                {service.description?.trim() ? service.description : 'Professional booking service'}
              </p>
              <footer>
                <span>{service.durationMinutes} min</span>
              </footer>
            </article>
          ))}
        </div>
      </section>

      <section>
        <div className="section-heading">
          <div>
            <span className="eyebrow">Team</span>
            <h2>Specialists</h2>
          </div>
          <span>{staff.length} available</span>
        </div>
        <div className="card-grid">
          {staff.map((member) => (
            <article className="catalog-card" key={member.id}>
              <div className="avatar">
                {member.fullName
                  .split(' ')
                  .map((part) => part[0])
                  .join('')
                  .slice(0, 2)}
              </div>
              <h3>{member.fullName}</h3>
              <p>
                {member.services.map((service) => service.name).join(' · ') || 'General bookings'}
              </p>
              <div className="hours">
                {member.workingHours.map((hours) => (
                  <span key={`${hours.dayOfWeek}-${hours.startTime}`}>
                    {hours.dayOfWeek.slice(0, 3)} {hours.startTime}–{hours.endTime}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
