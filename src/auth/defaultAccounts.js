export const DEFAULT_ADMIN_ACCOUNTS = {
    david: { email: 'david@pleiade.tech', password: 'shilla2005', name: 'Dev shilla' },
    toussaint: { email: 'toussaint@pleiade.tech', password: 'Toussaint!1', name: 'Toussaint Anderson' },
    ben: { email: 'ben@pleiade.tech', password: 'Ben!2222', name: 'Ir Ben' },
    obed: { email: 'obed@pleiade.tech', password: 'Obed!3333', name: 'Agisha Obed' },
    jean: { email: 'jean@pleiade.tech', password: 'Jean!4444', name: 'Ir Jean-jacques' },
    benite: { email: 'benite@pleiade.tech', password: 'Benite!5555', name: 'Benite Shamamba' },
    aseri: { email: 'aseri@pleiade.tech', password: 'Aseri!6666', name: 'Ir aseri' }
};

export const getDefaultAdminAccount = (login) => {
    const raw = (login ?? '').trim().toLowerCase();
    if (!raw) return null;

    const exact = DEFAULT_ADMIN_ACCOUNTS[raw];
    if (exact) return exact;

    const compact = raw.replace(/[^a-z]/g, '');
    for (const [key, value] of Object.entries(DEFAULT_ADMIN_ACCOUNTS)) {
        const compactKey = key.replace(/[^a-z]/g, '');
        if (compactKey === compact || key.includes(raw) || raw.includes(key)) {
            return value;
        }
    }

    return null;
};
