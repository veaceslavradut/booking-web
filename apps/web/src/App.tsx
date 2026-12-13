import { useEffect, useState, type SyntheticEvent } from 'react';
import './App.css';
import { graphqlRequest } from './graphql';

type Role = 'ADMIN' | 'STAFF' | 'CUSTOMER';
interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
}
interface Service {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  /** Decimal string, e.g. "30.00". */
  price: string;
}
interface Staff {
  id: string;
  fullName: string;
  services: { id: string; name: string }[];
  workingHours: { dayOfWeek: string; startTime: string; endTime: string }[];
}

const USER_FIELDS = 'id email fullName role';

function formField(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

function errorMessage(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}

export function App() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [user, setUser] = useState<User | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    graphqlRequest<{
      me: User | null;
      services: { items: Service[] };
      staff: { items: Staff[] };
    }>(
      `query Home {
        me { ${USER_FIELDS} }
        services { items { id name description durationMinutes price } }
        staff { items { id fullName services { id name } workingHours { dayOfWeek startTime endTime } } }
      }`,
    )
      .then((data) => {
        setUser(data.me);
        setServices(data.services.items);
        setStaff(data.staff.items);
      })
      .catch((caught: unknown) => {
        setError(errorMessage(caught, 'Could not load the catalog'));
      });
  }, []);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const credentials = { email: formField(form, 'email'), password: formField(form, 'password') };
    try {
      if (mode === 'login') {
        const data = await graphqlRequest<{ login: User }>(
          `mutation Login($input: LoginInput!) { login(input: $input) { ${USER_FIELDS} } }`,
          { input: credentials },
        );
        setUser(data.login);
      } else {
        const data = await graphqlRequest<{ register: User }>(
          `mutation Register($input: RegisterInput!) { register(input: $input) { ${USER_FIELDS} } }`,
          { input: { ...credentials, fullName: formField(form, 'fullName') } },
        );
        setUser(data.register);
      }
    } catch (caught) {
      setError(errorMessage(caught, 'Request failed'));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    try {
      await graphqlRequest<{ logout: boolean }>('mutation Logout { logout }');
      setUser(null);
    } catch (caught) {
      setError(errorMessage(caught, 'Could not sign out'));
    }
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
            <button
              type="button"
              onClick={() => {
                void logout();
              }}
            >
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
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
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

      {error && user && (
        <p className="error app-error" role="alert">
          {error}
        </p>
      )}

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
                <strong>{service.price} EUR</strong>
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
