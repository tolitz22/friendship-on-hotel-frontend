import {describe,expect,it} from 'vitest';
import * as oldUi from '../components/ui';
import * as ui from './components/ui';
import * as oldFeedback from '../components/QueryFeedback';
import * as feedback from './components/QueryFeedback';
import * as oldFormat from '../lib/format';
import * as format from './utils/format';

describe('shared module compatibility',()=>{
 it('keeps existing UI component identities and the legacy preview notice',()=>{
  expect(oldUi.Heading).toBe(ui.Heading);
  expect(oldUi.Panel).toBe(ui.Panel);
  expect(oldUi.Status).toBe(ui.Status);
  expect(oldUi.Stat).toBe(ui.Stat);
  expect(typeof oldUi.DemoNotice).toBe('function');
 });
 it('preserves the feedback exports and formatter implementations',()=>{
  expect(oldFeedback.QueryFeedback).toBe(feedback.QueryFeedback);
  expect(oldFeedback.messageForQueryError).toBe(feedback.messageForQueryError);
  expect(oldFormat.currency).toBe(format.currency);
  expect(oldFormat.dateLabel).toBe(format.dateLabel);
  expect(oldFormat.statusLabel).toBe(format.statusLabel);
  expect(oldFormat.readableDate).toBe(format.readableDate);
  expect(oldFormat.readableDateTime).toBe(format.readableDateTime);
 });
});
