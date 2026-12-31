// A member without a saved profile has just signed up and still has to enter a name.
// Nothing is stored until then, so closing the app halfway asks again; anyone already saved is never asked.
export const profileOf = saved => saved || {display_name: '', isNew: true};
