'use strict';
// Seeds a fresh database with demo data so the UI isn't empty on first launch.
module.exports = function seed(store) {
  const alice = store.createMember({ name: 'Alice Chen', email: 'alice@example.com' });
  const bob = store.createMember({ name: 'Bob Rivera', email: 'bob@example.com' });
  const sam = store.createMember({ name: 'Sam Patel', email: 'sam@example.com' });

  const site = store.createProject({
    name: 'Website Redesign',
    description: 'Refresh the marketing site with the new brand and improve page speed.',
    owner_id: alice.id,
    due_date: '2027-03-31',
  });
  const tasks = [
    { title: 'Audit current pages', status: 'done', priority: 'medium', assignee_id: alice.id, estimate_hours: 6 },
    { title: 'Design new homepage', status: 'review', priority: 'high', assignee_id: bob.id, estimate_hours: 16, due_date: '2027-01-15' },
    { title: 'Implement responsive nav', status: 'in_progress', priority: 'high', assignee_id: sam.id, estimate_hours: 8 },
    { title: 'Set up image CDN', status: 'todo', priority: 'medium', estimate_hours: 4 },
    { title: 'Write launch announcement', status: 'todo', priority: 'low', assignee_id: alice.id, estimate_hours: 3 },
    { title: 'Fix broken contact form', status: 'todo', priority: 'urgent', assignee_id: sam.id, estimate_hours: 2, due_date: '2026-12-20' },
  ];
  tasks.forEach((t) => store.createTask(site.id, t));

  const app = store.createProject({
    name: 'Mobile App v2',
    description: 'Offline mode, push notifications and a new onboarding flow.',
    owner_id: bob.id,
    status: 'on_hold',
  });
  store.createTask(app.id, { title: 'Offline sync spike', status: 'in_progress', priority: 'high', assignee_id: bob.id, estimate_hours: 12 });
  store.createTask(app.id, { title: 'Onboarding wireframes', status: 'todo', priority: 'medium', assignee_id: alice.id });
};
