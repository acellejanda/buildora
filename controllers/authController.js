/*
    MIT License
    
    Copyright (c) 2025 Christian I. Cabrera || XianFire Framework
    Mindoro State University - Philippines

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.
    */


import bcrypt from 'bcryptjs';
import { QueryTypes } from 'sequelize';
import { sequelize } from '../models/db.js';

const select = (sql, replacements = []) =>
  sequelize.query(sql, {
    replacements,
    type: QueryTypes.SELECT
  });

const isForm = (req) =>
  req.is('application/x-www-form-urlencoded');

const fail = (req, res, page, message, status = 400) => {
  if (isForm(req)) {
    return res.redirect(
      `/${page}?error=${encodeURIComponent(message)}`
    );
  }

  return res.status(status).json({ message });
};

export const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return fail(req, res, 'register', 'Fill in all fields.');
    }

    if (password.length < 6) {
      return fail(
        req,
        res,
        'register',
        'Password must be at least 6 characters.'
      );
    }

    const existing = await select(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );

    if (existing.length) {
      return fail(
        req,
        res,
        'register',
        'Email is already registered.'
      );
    }

    const hash = await bcrypt.hash(password, 10);

    await sequelize.query(
      `INSERT INTO users (name, email, password)
       VALUES (?, ?, ?)`,
      {
        replacements: [name, email, hash]
      }
    );

    if (isForm(req)) {
      return res.redirect('/login');
    }

    return res.status(201).json({
      message: 'Registered successfully'
    });

  } catch (error) {
    console.error('Register error:', error);

    return fail(
      req,
      res,
      'register',
      'Server error. Check the terminal.',
      500
    );
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return fail(
        req,
        res,
        'login',
        'Enter your email and password.'
      );
    }

    const rows = await select(
      'SELECT id, name, email, password FROM users WHERE email = ?',
      [email]
    );

    const user = rows[0];

    if (
      !user ||
      !(await bcrypt.compare(password, user.password))
    ) {
      return fail(
        req,
        res,
        'login',
        'Wrong email or password.',
        401
      );
    }

    // Regenerate session after successful authentication.
    req.session.regenerate((error) => {
      if (error) {
        console.error('Session regeneration error:', error);

        return fail(
          req,
          res,
          'login',
          'Unable to create login session.',
          500
        );
      }

      // Use the same session property as the existing middleware.
      req.session.userId = user.id;

      // Save before redirecting or responding.
      req.session.save((saveError) => {
        if (saveError) {
          console.error('Session save error:', saveError);

          return fail(
            req,
            res,
            'login',
            'Unable to save login session.',
            500
          );
        }

        if (isForm(req)) {
          return res.redirect('/workforce');
        }

        return res.json({
          message: 'Logged in',
          userId: user.id
        });
      });
    });

  } catch (error) {
    console.error('Login error:', error);

    return fail(
      req,
      res,
      'login',
      'Server error. Check the terminal.',
      500
    );
  }
};

export const logout = (req, res) => {
  if (!req.session) {
    return res.redirect('/login');
  }

  req.session.destroy((error) => {
    if (error) {
      console.error('Logout error:', error);
      return res.status(500).send('Unable to log out.');
    }

    res.clearCookie('connect.sid');

    if (isForm(req) || req.method === 'GET') {
      return res.redirect('/login');
    }

    return res.json({ message: 'Logged out' });
  });
};
