import { useSyncExternalStore } from 'react';

export type StoreListener<T> = (state: T, prevState: T) => void;

export interface StoreApi<T> {
  (): T;
  <U>(selector: (state: T) => U): U;
  getState: () => T;
  setState: (
    partial: Partial<T> | ((state: T) => Partial<T> | T),
    replace?: boolean,
  ) => void;
  subscribe: (listener: StoreListener<T>) => () => void;
}

export function createStore<T>(
  initializer: (
    set: StoreApi<T>['setState'],
    get: StoreApi<T>['getState'],
  ) => T,
): StoreApi<T> {
  const listeners = new Set<StoreListener<T>>();
  let state: T;

  const getState: StoreApi<T>['getState'] = () => state;

  const setState: StoreApi<T>['setState'] = (partial, replace = false) => {
    const prevState = state;
    const nextSlice =
      typeof partial === 'function'
        ? (partial as (s: T) => Partial<T> | T)(prevState)
        : partial;

    const nextState =
      replace || typeof prevState !== 'object' || prevState === null
        ? (nextSlice as T)
        : Object.assign({}, prevState, nextSlice);

    if (Object.is(nextState, prevState)) return;
    state = nextState;
    for (const listener of listeners) {
      listener(state, prevState);
    }
  };

  const subscribe: StoreApi<T>['subscribe'] = (listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  state = initializer(setState, getState);

  function useBoundStore(): T;
  function useBoundStore<U>(selector: (s: T) => U): U;
  function useBoundStore<U>(selector?: (s: T) => U): T | U {
    return useSyncExternalStore(
      subscribe,
      () => (selector ? selector(state) : state),
      () => (selector ? selector(state) : state),
    );
  }

  useBoundStore.getState = getState;
  useBoundStore.setState = setState;
  useBoundStore.subscribe = subscribe;

  return useBoundStore as StoreApi<T>;
}
