import {describe,expect,it} from 'vitest';
import {initialSettingsSection,settingsGroups,visibleSettingsGroups,websiteSectionFor} from './settingsNavigation';

describe('hotel settings navigation',()=>{
 it('keeps every existing settings destination in a single grouped navigation',()=>{
  const ids=settingsGroups.flatMap(group=>group.items.map(item=>item.id));
  expect(ids).toHaveLength(15);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toContain('website:payments');
  expect(ids).toContain('website:multi-room');
  expect(ids).toContain('website:pricing-calendar');
 });
 it('preserves website notification links and cancellation requests',()=>{
  expect(initialSettingsSection()).toBe('general');
  expect(initialSettingsSection('10')).toBe('website:requests');
  expect(initialSettingsSection('10','10')).toBe('website:cancellations');
  expect(websiteSectionFor('website:requests')).toBe('requests');
  expect(websiteSectionFor('website:cancellations')).toBe('cancellations');
  expect(websiteSectionFor('rooms')).toBeNull();
 });
 it('keeps website settings restricted to administrators',()=>{
  expect(visibleSettingsGroups(true)).toHaveLength(4);
  expect(visibleSettingsGroups(false)).toEqual([]);
  expect(visibleSettingsGroups(false,['settings.branding']).flatMap(group=>group.items.map(item=>item.id))).toEqual(['general']);
  expect(visibleSettingsGroups(false,['settings.website_rooms']).flatMap(group=>group.items.map(item=>item.id))).toEqual(['website:rooms']);
 });
});
