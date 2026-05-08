const STORE = new Map();

export const User = {
  async findById(id) {
    return STORE.get(id) || null;
  },
  async update(id, patch) {
    const prev = STORE.get(id) || { id, balance: 0 };
    const next = { ...prev, ...patch };
    STORE.set(id, next);
    return next;
  },
};
