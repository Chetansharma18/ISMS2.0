// TEMPORARY debug harness - delete after diagnosis
import { Component, signal } from '@angular/core';
import { ButtonComponent } from './shared/components/button/button.component';
import { SwitchComponent } from './shared/components/switch/switch.component';
import { TableComponent } from './shared/components/table/table.component';

@Component({
  selector: 'app-table-debug',
  standalone: true,
  imports: [TableComponent, ButtonComponent, SwitchComponent],
  template: `
    <div style="width: 900px">
      <app-table [columns]="cols" [data]="rows" [customTemplates]="{ access: accessTpl, menu: menuTpl, action: actionTpl }" />
    </div>
    <p id="log">{{ log() }}</p>
    <ng-template #accessTpl let-row>
      <label><input type="checkbox" class="dbg-check" (change)="log.set(log() + ' check' + row.id)" /> View</label>
    </ng-template>
    <ng-template #menuTpl let-row>
      <app-switch class="dbg-switch" [checked]="false" label="Not in menu" (toggled)="log.set(log() + ' switch' + row.id)" />
    </ng-template>
    <ng-template #actionTpl let-row>
      <button appButton size="sm" class="dbg-upload" (click)="log.set(log() + ' upload' + row.id)">Upload</button>
    </ng-template>
  `
})
export class TableDebugComponent {
  readonly log = signal('');
  readonly cols = [
    { key: '$index', label: 'S. No.', align: 'center' as const, width: 'w-14' },
    { key: 'name', label: 'Table', width: 'min-w-[240px]' },
    { key: 'access', label: 'Access', type: 'custom' as const, width: 'min-w-[260px]' },
    { key: 'menu', label: 'Menu', type: 'custom' as const, width: 'min-w-[240px]' },
    { key: 'action', label: 'Action', type: 'custom' as const, align: 'center' as const, width: 'min-w-[160px]' }
  ];
  readonly rows = [1, 2, 3].map(id => ({ id, name: 'Table ' + id + ' with a fairly long name' }));
}
