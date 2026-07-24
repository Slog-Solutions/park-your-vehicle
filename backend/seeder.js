// seedUsers.js
import bcrypt from "bcryptjs";
import { faker } from "@faker-js/faker";
import User from "./models/User.js"; // adjust path to your User model


// Function to generate a fake user
const generateFakeUser = async () => {
  return {
    name: faker.person.fullName(),
    email: faker.internet.email(),
    password: await bcrypt.hash(faker.internet.password(), 10), // insertMany skips the model's pre('save') hook, so hash here
    phone: faker.phone.number(),
    address: faker.location.streetAddress(),
    city: faker.location.city(),
    country: faker.location.country(),
    createdAt: faker.date.past(),
  };
};

// Insert 1000 users
// NOTE: uses the app's existing mongoose connection (managed by config/db.js) —
// it must not open or close its own connection, since this runs inside the live server.
const seedUsers = async () => {
  const users = await Promise.all(
    Array.from({ length: 1000 }, () => generateFakeUser())
  );

  await User.insertMany(users);
  console.log("✅ 1000 Fake Users Added!");
};

export default seedUsers;