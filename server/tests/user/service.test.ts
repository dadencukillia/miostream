import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import * as service from "@/api/user/services/user.service";
import * as usersSqlc from "@sqlc/users_sql";
import { getDatabasePool } from "../dbHelper";
import { newTestUser, wipeOAuthUsers } from "../oauthHelper";

describe("user service", () => {
	const db = getDatabasePool();
	let userId: string = "";
	let linkId: string = "";

	beforeAll(async () => {
		await wipeOAuthUsers();
	});

	afterAll(async () => {
		await wipeOAuthUsers();
	});

	test("create user", async () => {
		const user = await service.createUser(db, {
			nickname: "tester_service",
			fullName: "Service Tester",
			email: "service_test@miostream.dev",
			password: "password123",
			timezone: "Europe/Kyiv",
		});

		userId = user.userId;

		expect(user).toMatchObject({
			nickname: "tester_service",
			fullName: "Service Tester",
			email: "service_test@miostream.dev",
			userRole: "user",
			userStatus: "active",
			avatarUrl: null,
			timezone: "Europe/Kyiv",
		});
	});

	test("get user by id and email", async () => {
		const byId = await service.getUserById(db, userId);
		expect(byId).toMatchObject({
			userId,
			nickname: "tester_service",
			email: "service_test@miostream.dev",
		});

		const byEmail = await service.getUserByEmail(db, "SERVICE_TEST@MIOSTREAM.DEV");
		expect(byEmail.userId).toBe(userId);
	});

	test("update profile and customization", async () => {
		const updatedProfile = await service.updateUserProfile(db, userId, {
			nickname: "tester_pro",
			fullName: "Service Pro",
			bio: "Anime fan",
			timezone: "UTC",
		});

		expect(updatedProfile).toMatchObject({
			userId,
			nickname: "tester_pro",
			fullName: "Service Pro",
			bio: "Anime fan",
			timezone: "UTC",
		});

		const updatedCustom = await service.updateUserCustomization(db, userId, {
			profileFrameSlug: "beach-wars",
			profileBackgroundSlug: null,
		});

		expect(updatedCustom).toMatchObject({
			profileFrameUrl: "/cdn/personalization/frame/beach-wars",
			profileBackgroundUrl: null,
		});

		const clearedCustom = await service.updateUserCustomization(db, userId, {
			profileFrameSlug: null,
		});

		expect(clearedCustom).toMatchObject({
			profileFrameUrl: null,
			profileBackgroundUrl: null,
		});
	});

	test("credit daily streak", async () => {
		const first = await service.creditUserStreak(db, userId);
		expect(first).toMatchObject({
			userId,
			streak: 1,
			maxStreak: 1,
		});

		const second = await service.creditUserStreak(db, userId);
		expect(second).toMatchObject({
			userId,
			streak: 1,
			maxStreak: 1,
		});
	});

	test("preserves a streak credited after the initial read", async () => {
		const streakUserId = await newTestUser(
			db, "streak_conflict", "Streak Tester", "streak_conflict@miostream.dev",
			"streak-conflict", "user", "active",
		);
		const readUser = usersSqlc.getUserById;
		const read = spyOn(usersSqlc, "getUserById").mockImplementationOnce(async (client, args) => {
			const snapshot = await readUser(client, args);
			// Commit today's credit before the request can write using its old snapshot.
			await db.query(
				`UPDATE public.users
				SET max_streak = 2,
				    streak_start_date = (now() AT TIME ZONE timezone)::date - 1,
				    last_watch_date = (now() AT TIME ZONE timezone)::date
				WHERE user_id = $1`,
				[streakUserId],
			);
			return snapshot;
		});

		try {
			const credited = await service.creditUserStreak(db, streakUserId);
			expect(credited).toMatchObject({ streak: 2, maxStreak: 2 });
			expect(await service.getUserById(db, streakUserId)).toMatchObject({ streak: 2, maxStreak: 2 });
		} finally {
			read.mockRestore();
		}
	});

	test("update password", async () => {
		await service.updateUserPassword(db, userId, {
			oldPassword: "password123",
			newPassword: "newPassword456",
		});

		expect(
			service.updateUserPassword(db, userId, {
				oldPassword: "wrongPassword",
				newPassword: "brandNewPassword",
			})
		).rejects.toThrow();
	});

	test("update status and role", async () => {
		const updatedStatus = await service.updateUserStatus(db, userId, "banned");
		expect(updatedStatus.userStatus).toBe("banned");

		const updatedRole = await service.updateUserRole(db, userId, "admin");
		expect(updatedRole.userRole).toBe("admin");
	});

	test("user links lifecycle", async () => {
		const link = await service.createUserLink(
			db,
			userId,
			"https://github.com/miostream"
		);
		linkId = link.userLinkId;
		expect(link.userLinkUrl).toBe("https://github.com/miostream");

		const links = await service.listUserLinksByUserId(db, userId);
		expect(links.length).toBe(1);
		expect(links[0]?.userLinkUrl).toBe("https://github.com/miostream");

		const updated = await service.updateUserLink(
			db,
			userId,
			linkId,
			"https://gitlab.com/miostream"
		);
		expect(updated.userLinkUrl).toBe("https://gitlab.com/miostream");

		await service.deleteUserLinkById(db, userId, linkId);
		const emptyLinks = await service.listUserLinksByUserId(db, userId);
		expect(emptyLinks.length).toBe(0);
	});

	test("delete user", async () => {
		await service.deleteUserById(db, userId);

		expect(service.getUserById(db, userId)).rejects.toThrow();
	});
});
