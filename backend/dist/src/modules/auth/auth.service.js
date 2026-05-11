import bcrypt from "bcryptjs";
import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { HttpError } from "../../lib/http-error.js";
import { signAccessToken } from "../../lib/jwt.js";
import { hashToken } from "../../lib/security.js";
import { buildUserContext } from "../../middlewares/auth.js";
export async function login(email, password) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.password) {
        throw new HttpError(401, "Invalid email or password");
    }
    const passwordMatches = await bcrypt.compare(password, user.password);
    if (!passwordMatches) {
        throw new HttpError(401, "Invalid email or password");
    }
    const context = await buildUserContext(user.id);
    const token = signAccessToken({ sub: user.id, email: user.email });
    return { token, user: context };
}
export async function acceptInvitation(token, password) {
    const tokenHash = hashToken(token);
    const invitation = await prisma.invitationToken.findUnique({
        where: { tokenHash },
        include: { user: true }
    });
    if (!invitation || invitation.acceptedAt) {
        throw new HttpError(400, "Invitation link is invalid or already used");
    }
    if (invitation.expiresAt < new Date()) {
        throw new HttpError(400, "Invitation link has expired");
    }
    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.$transaction([
        prisma.user.update({
            where: { id: invitation.userId },
            data: { password: passwordHash }
        }),
        prisma.invitationToken.update({
            where: { id: invitation.id },
            data: { acceptedAt: new Date() }
        })
    ]);
    const context = await buildUserContext(invitation.userId);
    const accessToken = signAccessToken({ sub: invitation.userId, email: invitation.user.email });
    return {
        token: accessToken,
        user: context,
        expiresIn: env.JWT_EXPIRES_IN
    };
}
