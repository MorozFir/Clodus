import { execSync } from 'node:child_process';

export function archiveDatabase(label: string): void {
  execSync('tar czf /var/backups/users-' + label + '.tgz users.db');
}
