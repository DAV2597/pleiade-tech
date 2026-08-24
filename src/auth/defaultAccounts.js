export const DEFAULT_ADMIN_ACCOUNTS = {
    david: { email: 'david@pleiade.tech', password: 'David!2005', name: 'Dev shilla' },
    toussaint: { email: 'toussaint@pleiade.tech', password: 'Toussaint!1', name: 'Toussaint Anderson' },
    ben: { email: 'ben@pleiade.tech', password: 'Ben!2222', name: 'Ir Ben' },
    obed: { email: 'obed@pleiade.tech', password: 'Obed!3333', name: 'Agisha Obed' },
    jean: { email: 'jean@pleiade.tech', password: 'Jean!4444', name: 'Ir Jean-jacques' },
    benite: { email: 'benite@pleiade.tech', password: 'Benite!5555', name: 'Benite Shamamba' },
    aseri: { email: 'aseri@pleiade.tech', password: 'Aseri!6666', name: 'Ir aseri' }
};

export const getDefaultAdminAccount = (login) => {
    return DEFAULT_ADMIN_ACCOUNTS[login.trim().toLowerCase()] || null;
};
