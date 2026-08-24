export const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{6,}$/;

export const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
export const isValidName = (name) => /^[\p{L}][\p{L} '\u2019-]{1,79}$/u.test(name.trim());
export const isStrongPassword = (password) => PASSWORD_RULE.test(password);
export const passwordError = 'Le mot de passe doit contenir au moins 6 caractères, une majuscule, une minuscule, un chiffre et un symbole.';
