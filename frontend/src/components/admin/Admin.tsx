import type {ReactNode} from 'react';
import {useStats, useUserUsage} from '../../api/admin';
import type {DayTotals, Stats} from '../../api/admin';
import {Loading} from '../account/Loading';
import {SettingsSection} from '../account/SettingsSection';
import {LoadProblem} from '../documents/LoadProblem';
import {DayChart} from './DayChart';
import {count, dayText, lastDays, size} from './format';
import {SignupSwitch} from './SignupSwitch';
import {UserTable} from './UserTable';

const charts = [
  {key: 'visitors', title: 'Visitors per day'},
  {key: 'visits', title: 'Visits per day'},
  {key: 'signups', title: 'Sign-ups per day'},
] as const;

export function Admin() {
  const stats = useStats();
  const users = useUserUsage();
  const error = stats.error ?? users.error;

  return (
    <>
      {error && (
        <LoadProblem
          what="Some numbers did not load."
          error={error}
          onRetry={() => {
            void stats.refetch();
            void users.refetch();
          }}
        />
      )}
      {stats.data ? <Numbers stats={stats.data} /> : !error && <Loading />}
      {stats.data && users.data && (
        <Section title="Users">
          <UserTable users={users.data} today={stats.data.days.at(-1)!.day} />
        </Section>
      )}
    </>
  );
}

function Numbers({stats}: {stats: Stats}) {
  const {users, days, storage, written, signups} = stats;
  const today = days.at(-1)!;
  const byDay = new Map(days.map(total => [total.day, total]));
  const shown = lastDays(today.day).map(day => ({
    day,
    total: byDay.get(day) ?? null,
  }));
  const partial = days.length < shown.length;

  return (
    <>
      <SettingsSection title="New sign-ups">
        <SignupSwitch signups={signups} />
      </SettingsSection>
      <SettingsSection title="Storage">
        <p>
          {size(storage.used)} of {size(storage.limit)}
          {storage.used >= storage.limit && ' (full: nothing new is saved)'}
        </p>
        <p>
          Written today: {size(written.used)} of {size(written.limit)}
        </p>
      </SettingsSection>
      <Section title="Last 30 days">
        <dl className="mb-8 grid grid-cols-3 gap-4">
          <Total label="Users" value={users.total}>
            {users.new > 0 && ` +${count(users.new)}`}
          </Total>
          <Total label="Active in 7 days" value={users.active} />
          <Total label="Visitors today" value={today.visitors} />
        </dl>
        <div className="space-y-8">
          {charts.map(({key, title}) => (
            <DayChart
              key={key}
              title={title}
              days={shown.map(({day, total}) => ({
                day,
                value: total?.[key] ?? null,
              }))}
            />
          ))}
        </div>
        <p className="mt-6 text-muted">
          Days are in UTC.
          {partial && ` Counted since ${dayText(days[0]!.day, today.day)}.`}
        </p>
        <DayTable days={days} today={today.day} />
      </Section>
    </>
  );
}

function Section({title, children}: {title: string; children: ReactNode}) {
  return (
    <section aria-label={title} className="border-t-2 border-base-300 py-7">
      <h2 className="mb-5 text-[19px] leading-tight font-semibold">{title}</h2>
      {children}
    </section>
  );
}

interface TotalProps {
  label: string;
  value: number;
  children?: ReactNode;
}

function Total({label, value, children}: TotalProps) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="text-[24px] leading-tight font-semibold tabular-nums">
        {count(value)}
        <span className="text-[14px] font-normal text-muted">{children}</span>
      </dd>
    </div>
  );
}

/** The charts again, for screen readers. */
function DayTable({days, today}: {days: DayTotals[]; today: string}) {
  return (
    <div className="sr-only">
      <table>
        <caption>Numbers per day</caption>
        <thead>
          <tr>
            {['Day', 'Visitors', 'Visits', 'Sign-ups'].map(name => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map(({day, visitors, visits, signups}) => (
            <tr key={day}>
              <th scope="row">{dayText(day, today)}</th>
              <td>{count(visitors)}</td>
              <td>{count(visits)}</td>
              <td>{count(signups)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
