import DataLoader from 'dataloader';
import { PrismaClient } from '@prisma/client';

export interface Loaders {
  postsLoader: DataLoader<string, unknown[]>;
  profilesLoader: DataLoader<string, unknown | null>;
  memberTypesLoader: DataLoader<string, unknown | null>;
  userSubscribedToLoader: DataLoader<string, unknown[]>;
  subscribedToUserLoader: DataLoader<string, unknown[]>;
}

export function createLoaders(prisma: PrismaClient): Loaders {
  const postsLoader = new DataLoader<string, unknown[]>(async (authorIds) => {
    const posts = await prisma.post.findMany({
      where: {
        authorId: {
          in: authorIds as string[],
        },
      },
    });

    const postsByAuthorId = authorIds.map((authorId) =>
      posts.filter((post) => post.authorId === authorId),
    );

    return postsByAuthorId;
  });

  const profilesLoader = new DataLoader<string, unknown | null>(async (userIds) => {
    const profiles = await prisma.profile.findMany({
      where: {
        userId: {
          in: userIds as string[],
        },
      },
    });

    const profilesByUserId = userIds.map(
      (userId) => profiles.find((profile) => profile.userId === userId) || null,
    );

    return profilesByUserId;
  });

  const memberTypesLoader = new DataLoader<string, unknown | null>(async (memberTypeIds) => {
    const memberTypes = await prisma.memberType.findMany({
      where: {
        id: {
          in: memberTypeIds as string[],
        },
      },
    });

    const memberTypesById = memberTypeIds.map(
      (id) => memberTypes.find((mt) => mt.id === id) || null,
    );

    return memberTypesById;
  });

  const userSubscribedToLoader = new DataLoader<string, unknown[]>(async (userIds) => {
    const subscriptions = await prisma.subscribersOnAuthors.findMany({
      where: {
        subscriberId: {
          in: userIds as string[],
        },
      },
      include: {
        author: true,
      },
    });

    const subscriptionsByUserId = userIds.map((userId) =>
      subscriptions.filter((sub) => sub.subscriberId === userId).map((sub) => sub.author),
    );

    return subscriptionsByUserId;
  });

  const subscribedToUserLoader = new DataLoader<string, unknown[]>(async (userIds) => {
    const subscriptions = await prisma.subscribersOnAuthors.findMany({
      where: {
        authorId: {
          in: userIds as string[],
        },
      },
      include: {
        subscriber: true,
      },
    });

    const subscriptionsByUserId = userIds.map((userId) =>
      subscriptions.filter((sub) => sub.authorId === userId).map((sub) => sub.subscriber),
    );

    return subscriptionsByUserId;
  });

  return {
    postsLoader,
    profilesLoader,
    memberTypesLoader,
    userSubscribedToLoader,
    subscribedToUserLoader,
  };
}

