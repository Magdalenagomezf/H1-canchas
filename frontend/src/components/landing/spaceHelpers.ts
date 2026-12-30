const priceFormatter = new Intl.NumberFormat('es-AR');
export const formatPrice = (value: number) => priceFormatter.format(value);
