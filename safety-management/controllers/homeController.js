export const home = (req, res) => res.redirect(req.session?.userId ? '/safety' : '/login');
export const loginPage = (req, res) => res.render('login', { title: 'Sign in · Buildora Safety' });
