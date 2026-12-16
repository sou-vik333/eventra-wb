#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/b1099f120e8e50ddda7e6d4638ea884997a5a6fd29a663967d39f7378440c448/contract';
import startContract from '../../snapshots/b1099f120e8e50ddda7e6d4638ea884997a5a6fd29a663967d39f7378440c448/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ce4b1a4086ab1dbf01953c829a8d2715a60b5fa7a32f76a162cf9d31898442e4/contract';
import endContract from '../../snapshots/ce4b1a4086ab1dbf01953c829a8d2715a60b5fa7a32f76a162cf9d31898442e4/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [];
  }
}

MigrationCLI.run(import.meta.url, M);
