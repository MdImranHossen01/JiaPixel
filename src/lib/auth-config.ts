import { type NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import connectDB from './db';
import User from '@/models/User';
import { generateTokens } from './jwt-utils';

function normalizeBDPhoneVariants(raw: string): string[] {
  const digits = raw.replace(/\D/g, '');
  if (!digits || digits.length < 10) return [];
  const local11 =
    digits.startsWith('880') && digits.length === 13
      ? digits.slice(2)
      : digits.length === 10 && digits.startsWith('1')
        ? `0${digits}`
        : digits;
  const variants = new Set<string>([raw.trim(), digits, local11]);
  if (local11.startsWith('01') && local11.length === 11) {
    variants.add(`88${local11}`);
    variants.add(`+88${local11}`);
  }
  return Array.from(variants);
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email or Mobile Number', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const identifier = (credentials?.email || '').trim();
        const password = credentials?.password || '';

        if (!identifier) {
          throw new Error('Please enter your email or mobile number.');
        }

        await connectDB();

        const isEmail = identifier.includes('@');
        let user: any = null;

        if (isEmail) {
          const cleanEmail = identifier.toLowerCase();
          user = await User.findOne({ email: cleanEmail }).select('+password');
        } else {
          const phoneVariants = normalizeBDPhoneVariants(identifier);
          if (phoneVariants.length === 0) {
            throw new Error('Please enter a valid mobile number (e.g. 01XXXXXXXXX).');
          }
          user = await User.findOne({ phone: { $in: phoneVariants } }).select('+password');
        }

        if (!user) {
          throw new Error(
            isEmail
              ? 'No account found with this email address.'
              : 'No account found with this mobile number.'
          );
        }

        // FashionVally / SingleTenant rule:
        // If user has a password set, validate it. If no password is set, allow passwordless login.
        if (user.password) {
          if (!password) {
            throw new Error('Password is required for this account.');
          }
          const isValid = await bcrypt.compare(password, user.password);
          if (!isValid) {
            throw new Error('Incorrect password. Please try again.');
          }
        }

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          image: user.image || null,
          role: user.role || 'user',
        } as any;
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      try {
        console.log('🔐 SIGNIN CALLBACK - Starting...');

        // Only handle Google OAuth
        if (account?.provider === 'google') {
          await connectDB();

          // Check if user exists
          const existingUser = await User.findOne({ email: user.email });

          if (!existingUser) {
            // Create new user
            await User.create({
              name: user.name,
              email: user.email,
              image: user.image,
              emailVerified: new Date(),
              role: 'user',
            });
            console.log('✅ New user created');
          } else {
            console.log('✅ User already exists');
            // Update user image if it's different
            if (user.image && existingUser.image !== user.image) {
              await User.updateOne(
                { email: user.email },
                { image: user.image }
              );
            }
          }
        }
        return true;
      } catch (error) {
        console.error('❌ SignIn callback error:', error);
        return false;
      }
    },

    async jwt({ token, user, account, trigger }) {
      // Only query MongoDB on initial sign-in, explicit session update, or if token lacks id/role.
      // Avoids hitting MongoDB on every single /api/auth/session request (saves Vercel Function time & DB load).
      const emailToLookup = user?.email || token?.email;
      const shouldSyncDb = Boolean(user || trigger === 'update' || !token.id || !token.role);

      if (emailToLookup && shouldSyncDb) {
        try {
          await connectDB();
          const dbUser = await User.findOne({ email: String(emailToLookup).toLowerCase() }).select('_id role name image');

          if (dbUser) {
            token.id = dbUser._id.toString();
            token.role = dbUser.role;
            token.name = dbUser.name;
            token.image = dbUser.image || token.picture || null;
          }
        } catch (error: any) {
          console.error('JWT callback DB sync error:', error);
        }
      }

      // Generate/refresh custom JWT tokens only on initial sign-in
      if (user && account) {
        try {
          await connectDB();
          const dbUser = await User.findOne({ email: String(user.email || '').toLowerCase() });
          if (dbUser) {
            const tokens = await generateTokens(dbUser);
            token.accessToken = tokens.accessToken;
            token.refreshToken = tokens.refreshToken;
          }
        } catch (error: any) {
          console.error('JWT callback token generation error:', error);
          token.error = error.message || 'TokenGenerationError';
        }
      }

      return token;
    },

    async session({ session, token }) {
      try {
        if (token.error) {
          session.error = token.error as string;
        }

        if (token.accessToken) {
          session.accessToken = token.accessToken as string;
          if (token.refreshToken) {
            session.refreshToken = token.refreshToken as string;
          }
        }

        if (token.id) {
          session.user = {
            ...session.user,
            id: typeof token.id === 'string' ? token.id : String(token.id),
            role: typeof token.role === 'string' ? token.role : undefined,
            name: typeof token.name === 'string' ? token.name : undefined,
            image: typeof token.image === 'string' ? token.image : undefined,
          };
        }

        return session;
      } catch (error) {
        console.error('Session callback error:', error);
        return session;
      }
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  debug: process.env.NODE_ENV === 'development',
  secret: process.env.NEXTAUTH_SECRET,
};
