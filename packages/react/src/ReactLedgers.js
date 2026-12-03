import ReactSharedInternals from 'shared/ReactSharedInternals';
import {REACT_LEDGER_DATA_TYPE, REACT_LEDGER_TOTAL_TYPE} from 'shared/ReactSymbols';
import {
  BIT_LEDGER,
  MASK_LEDGER,
  MIN_LEDGER,
  MAX_LEDGER,
  SET_LEDGER,
} from 'react-server/src/ReactFlightLedgers';

function createLedger(kind) {
  const ledger = {kind};
  if (__DEV__ && Object.freeze) {
    Object.freeze(ledger);
  }
  return ledger;
}

export function createBitLedger() {
  return createLedger(BIT_LEDGER);
}

export function createMaskLedger() {
  return createLedger(MASK_LEDGER);
}

export function createMinLedger() {
  return createLedger(MIN_LEDGER);
}

export function createMaxLedger() {
  return createLedger(MAX_LEDGER);
}

export function createSetLedger() {
  return createLedger(SET_LEDGER);
}

function normalizeLedgerEntry(ledger, entry) {
  switch (ledger.kind) {
    case BIT_LEDGER:
      return true;
    case MASK_LEDGER:
      return entry >>> 0;
    case MIN_LEDGER:
    case MAX_LEDGER:
      if (typeof entry === 'number' && isNaN(entry)) {
        throw new Error(
          'NaN cannot be added to a min or max ledger. NaN compares as ' +
            'neither smaller nor larger than any number, so the total would ' +
            'depend on the order of the writes.',
        );
      }
      break;
    default:
      if ((typeof entry === 'object' || typeof entry === 'function') && entry !== null) {
        throw new Error(
          'Only a primitive can be added to a set ledger. A set ledger ' +
            'nets entries by value, but a Set can only compare this entry ' +
            'by reference, so structurally equal entries would silently ' +
            'count as distinct. Primitives are the only entries whose ' +
            'equality is well defined.',
        );
      }
      if (typeof entry === 'symbol' && Symbol.keyFor(entry) === undefined) {
        throw new Error(
          'Only a global symbol received from Symbol.for(...) can be added ' +
            'to a set ledger. A set ledger nets entries by value, but a ' +
            'symbol that is not registered has no name to net it by, so no ' +
            'other entry could ever equal it and it could not reach the ' +
            'client.',
        );
      }
  }
  // -0 becomes 0.
  return entry === 0 ? 0 : entry;
}

export function addToLedger(ledger, entry) {
  const normalized = normalizeLedgerEntry(ledger, entry);
  const dispatcher = ReactSharedInternals.A;
  // Only Flight collects ledger entries.
  if (dispatcher !== null && dispatcher.addToLedger !== undefined) {
    dispatcher.addToLedger(ledger, normalized);
  }
}

function throwOnRead() {
  // Awaiting a total during the render could make the render wait for its own completion.
  throw new Error(
    'A ledger total cannot be read in a Server Components environment. ' +
      'Pass it to the client, where it resolves after the response has ' +
      'finished streaming.',
  );
}

// The capture takes effect where the returned data is rendered; until then it belongs to no
// request.
export function captureLedgers(input, ledgers) {
  const totals = [];
  for (let i = 0; i < ledgers.length; i++) {
    totals.push({$$typeof: REACT_LEDGER_TOTAL_TYPE, type: ledgers[i], then: throwOnRead});
  }
  return {data: {$$typeof: REACT_LEDGER_DATA_TYPE, totals, input}, ledgers: totals};
}
