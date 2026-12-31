import {useState} from 'react';
import type {UserUsage} from '../../api/admin';
import {count, dayText, daysAgoText, size} from './format';

type Column = Exclude<keyof UserUsage, 'id' | 'emailVerified'>;

const columns: Array<{key: Column; label: string}> = [
  {key: 'email', label: 'User'},
  {key: 'createdAt', label: 'Joined'},
  {key: 'lastActive', label: 'Last active'},
  {key: 'activeDays', label: 'Days active'},
  {key: 'documents', label: 'Docs'},
  {key: 'words', label: 'Words'},
  {key: 'bytes', label: 'Stored'},
];

interface UserTableProps {
  users: UserUsage[];
  today: string;
}

export function UserTable({users, today}: UserTableProps) {
  const [sort, setSort] = useState<{key: Column; down: boolean}>({
    key: 'lastActive',
    down: true,
  });

  function sortBy(key: Column) {
    // Names start at A, everything else with the most.
    const down = sort.key === key ? !sort.down : key !== 'email';
    setSort({key, down});
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap tabular-nums">
        <thead>
          <tr className="border-b-2 border-base-300">
            {columns.map(({key, label}) => (
              <th
                key={key}
                scope="col"
                aria-sort={
                  sort.key !== key
                    ? undefined
                    : sort.down
                      ? 'descending'
                      : 'ascending'
                }
                className={key === 'email' ? 'text-left' : 'text-right'}
              >
                <button
                  type="button"
                  className={`cursor-pointer py-2 font-semibold ${key === 'email' ? 'pr-3' : 'pl-3'}`}
                  onClick={() => sortBy(key)}
                >
                  {label}
                  {sort.key === key && (
                    <span aria-hidden> {sort.down ? '↓' : '↑'}</span>
                  )}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted(users, sort.key, sort.down).map(user => (
            <tr key={user.id} className="border-b border-base-300 text-right">
              <th scope="row" className="py-2 text-left font-normal">
                <span className="block max-w-60 truncate" title={user.email}>
                  {user.email}
                </span>
                {!user.emailVerified && (
                  <span className="text-muted">not confirmed</span>
                )}
              </th>
              <td className="pl-3">
                {dayText(user.createdAt.slice(0, 10), today)}
              </td>
              <td className="pl-3">
                {user.lastActive ? daysAgoText(user.lastActive, today) : '–'}
              </td>
              <td className="pl-3">{count(user.activeDays)}</td>
              <td className="pl-3">{count(user.documents)}</td>
              <td className="pl-3">{count(user.words)}</td>
              <td className="pl-3">{size(user.bytes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Whoever has no value comes last, either way. */
function sorted(users: UserUsage[], key: Column, down: boolean) {
  return users.toSorted((a, b) => {
    const [x, y] = [a[key], b[key]];
    if (x === y) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return x < y === down ? 1 : -1;
  });
}
