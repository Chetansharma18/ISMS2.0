import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { LoadingService } from './loading.service';
import { LOADER_CONFIG } from '../../shared/components/loader/loader.component';

describe('LoadingService', () => {
  let service: LoadingService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    service = TestBed.inject(LoadingService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('tracks concurrent begin/end operations without premature clearing', () => {
    service.begin();
    service.begin();
    expect(service.isLoading()).toBe(true);
    expect(service.pendingCount()).toBe(2);
    service.end();
    expect(service.isLoading()).toBe(true);
    expect(service.pendingCount()).toBe(1);
    service.end();
    expect(service.isLoading()).toBe(false);
    expect(service.pendingCount()).toBe(0);
  });

  it('never lets the pending count go below zero', () => {
    service.end();
    expect(service.pendingCount()).toBe(0);
    service.endRead();
    expect(service.pendingReads()).toBe(0);
  });

  it('counts in-flight reads separately', () => {
    service.beginRead();
    service.beginRead();
    expect(service.pendingReads()).toBe(2);
    service.endRead();
    expect(service.pendingReads()).toBe(1);
  });

  it('shows an operation only after its display delay (anti-flicker)', () => {
    const delay = LOADER_CONFIG.navigation!.delayMs!;
    const id = service.start('navigation');
    expect(service.operations().length).toBe(1);
    expect(service.visibleOperations().length).toBe(0);
    vi.advanceTimersByTime(delay);
    expect(service.visibleOperations().map(op => op.id)).toEqual([id]);
    service.finish(id);
    expect(service.operations().length).toBe(0);
    expect(service.visibleOperations().length).toBe(0);
  });

  it('never shows an operation finished before its delay elapsed', () => {
    const id = service.start('navigation');
    service.finish(id);
    vi.advanceTimersByTime(10_000);
    expect(service.visibleOperations().length).toBe(0);
  });

  it('shows zero-delay operations immediately', () => {
    service.start('startup');
    expect(service.visibleOperations().length).toBe(1);
  });

  it('does not track activities that have no loader config', () => {
    const id = service.start('background');
    expect(typeof id).toBe('string');
    expect(service.operations().length).toBe(0);
  });

  it('applies overrides on top of the activity config', () => {
    service.start('save', undefined, { message: 'Custom', delayMs: 0 });
    const op = service.visibleOperations()[0];
    expect(op.config.message).toBe('Custom');
    expect(op.config.variant).toBe(LOADER_CONFIG.save!.variant);
  });

  it('clamps progress between 0 and 100', () => {
    const id = service.start('file-upload');
    service.updateProgress(id, 150);
    expect(service.operations()[0].progress).toBe(100);
    service.updateProgress(id, -5);
    expect(service.operations()[0].progress).toBe(0);
  });

  it('finds the visible operation for a target', () => {
    service.start('save', 'save-button');
    service.start('update', 'other');
    expect(service.activeForTarget('save-button')?.activity).toBe('save');
    expect(service.activeForTarget('missing')).toBeUndefined();
  });
});
