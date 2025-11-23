import {
  GraphQLSchema,
  GraphQLObjectType,
  GraphQLList,
  GraphQLNonNull,
  GraphQLString,
  GraphQLFloat,
  GraphQLInt,
  GraphQLBoolean,
  GraphQLEnumType,
  GraphQLInputObjectType,
  GraphQLResolveInfo,
} from 'graphql';
import { UUIDType } from './types/uuid.js';
import { MemberTypeId } from '../member-types/schemas.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { parseResolveInfo, ResolveTree } from 'graphql-parse-resolve-info';
import { Loaders } from './loaders.js';

export function createSchema(prisma: PrismaClient, loaders: Loaders) {
  const MemberTypeIdEnum = new GraphQLEnumType({
    name: 'MemberTypeId',
    values: {
      BASIC: { value: MemberTypeId.BASIC },
      BUSINESS: { value: MemberTypeId.BUSINESS },
    },
  });

  const MemberType = new GraphQLObjectType({
    name: 'MemberType',
    fields: () => ({
      id: { type: new GraphQLNonNull(MemberTypeIdEnum) },
      discount: { type: new GraphQLNonNull(GraphQLFloat) },
      postsLimitPerMonth: { type: new GraphQLNonNull(GraphQLInt) },
    }),
  });

  const Post = new GraphQLObjectType({
    name: 'Post',
    fields: () => ({
      id: { type: new GraphQLNonNull(UUIDType) },
      title: { type: new GraphQLNonNull(GraphQLString) },
      content: { type: new GraphQLNonNull(GraphQLString) },
    }),
  });

  const Profile = new GraphQLObjectType({
    name: 'Profile',
    fields: () => ({
      id: { type: new GraphQLNonNull(UUIDType) },
      isMale: { type: new GraphQLNonNull(GraphQLBoolean) },
      yearOfBirth: { type: new GraphQLNonNull(GraphQLInt) },
      memberType: {
        type: new GraphQLNonNull(MemberType),
        resolve: async (parent: { memberTypeId: string; memberType?: unknown }) => {
          if (parent.memberType !== undefined) {
            return parent.memberType;
          }
          return loaders.memberTypesLoader.load(parent.memberTypeId);
        },
      },
    }),
  });

  const User = new GraphQLObjectType({
    name: 'User',
    fields: () => ({
      id: { type: new GraphQLNonNull(UUIDType) },
      name: { type: new GraphQLNonNull(GraphQLString) },
      balance: { type: new GraphQLNonNull(GraphQLFloat) },
      profile: {
        type: Profile,
        resolve: async (parent: { id: string }) => {
          return loaders.profilesLoader.load(parent.id);
        },
      },
      posts: {
        type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(Post))),
        resolve: async (parent: { id: string }) => {
          return loaders.postsLoader.load(parent.id);
        },
      },
      userSubscribedTo: {
        type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(User))),
        resolve: async (parent: { id: string; userSubscribedTo?: unknown[] }) => {
          if (parent.userSubscribedTo !== undefined) {
            return parent.userSubscribedTo;
          }
          return loaders.userSubscribedToLoader.load(parent.id);
        },
      },
      subscribedToUser: {
        type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(User))),
        resolve: async (parent: { id: string; subscribedToUser?: unknown[] }) => {
          if (parent.subscribedToUser !== undefined) {
            return parent.subscribedToUser;
          }
          return loaders.subscribedToUserLoader.load(parent.id);
        },
      },
    }),
  });

  const CreateUserInput = new GraphQLInputObjectType({
    name: 'CreateUserInput',
    fields: {
      name: { type: new GraphQLNonNull(GraphQLString) },
      balance: { type: new GraphQLNonNull(GraphQLFloat) },
    },
  });

  const ChangeUserInput = new GraphQLInputObjectType({
    name: 'ChangeUserInput',
    fields: {
      name: { type: GraphQLString },
      balance: { type: GraphQLFloat },
    },
  });

  const CreatePostInput = new GraphQLInputObjectType({
    name: 'CreatePostInput',
    fields: {
      title: { type: new GraphQLNonNull(GraphQLString) },
      content: { type: new GraphQLNonNull(GraphQLString) },
      authorId: { type: new GraphQLNonNull(UUIDType) },
    },
  });

  const ChangePostInput = new GraphQLInputObjectType({
    name: 'ChangePostInput',
    fields: {
      title: { type: GraphQLString },
      content: { type: GraphQLString },
    },
  });

  const CreateProfileInput = new GraphQLInputObjectType({
    name: 'CreateProfileInput',
    fields: {
      isMale: { type: new GraphQLNonNull(GraphQLBoolean) },
      yearOfBirth: { type: new GraphQLNonNull(GraphQLInt) },
      userId: { type: new GraphQLNonNull(UUIDType) },
      memberTypeId: { type: new GraphQLNonNull(MemberTypeIdEnum) },
    },
  });

  const ChangeProfileInput = new GraphQLInputObjectType({
    name: 'ChangeProfileInput',
    fields: {
      isMale: { type: GraphQLBoolean },
      yearOfBirth: { type: GraphQLInt },
      memberTypeId: { type: MemberTypeIdEnum },
    },
  });

  const RootQueryType = new GraphQLObjectType({
    name: 'RootQueryType',
    fields: {
      memberTypes: {
        type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(MemberType))),
        resolve: async () => {
          return prisma.memberType.findMany();
        },
      },
      memberType: {
        type: MemberType,
        args: {
          id: { type: new GraphQLNonNull(MemberTypeIdEnum) },
        },
        resolve: async (_parent, args: { id: string }) => {
          return prisma.memberType.findUnique({
            where: { id: args.id },
          });
        },
      },
      users: {
        type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(User))),
        resolve: async (_parent, _args, _context, info: GraphQLResolveInfo) => {
          const parsedInfo = parseResolveInfo(info) as ResolveTree | null;
          
          const userFields = parsedInfo?.fieldsByTypeName?.User;
          const needsUserSubscribedTo = userFields?.userSubscribedTo !== undefined;
          const needsSubscribedToUser = userFields?.subscribedToUser !== undefined;

          const include: {
            userSubscribedTo?: boolean | {
              include: {
                author: true;
              };
            };
            subscribedToUser?: boolean | {
              include: {
                subscriber: true;
              };
            };
          } = {};

          if (needsUserSubscribedTo) {
            include.userSubscribedTo = {
              include: {
                author: true,
              },
            };
          }
          if (needsSubscribedToUser) {
            include.subscribedToUser = {
              include: {
                subscriber: true,
              },
            };
          }

          type UserWithIncludes = Prisma.UserGetPayload<{
            include: {
              userSubscribedTo?: {
                include: {
                  author: true;
                };
              };
              subscribedToUser?: {
                include: {
                  subscriber: true;
                };
              };
            };
          }>;

          const users = await prisma.user.findMany({
            include: Object.keys(include).length > 0 ? include : undefined,
          }) as UserWithIncludes[];

          if (needsUserSubscribedTo || needsSubscribedToUser) {
            const transformedUsers = users.map((user) => {
              const transformed = { ...user } as Omit<UserWithIncludes, 'userSubscribedTo' | 'subscribedToUser'> & {
                userSubscribedTo?: unknown[];
                subscribedToUser?: unknown[];
              };

              if (needsUserSubscribedTo && user.userSubscribedTo) {
                const subscriptions = user.userSubscribedTo as unknown as Array<{
                  author: Prisma.UserGetPayload<{}>;
                }>;
                const authorList = subscriptions.map((sub) => sub.author).filter(Boolean) as unknown[];
                loaders.userSubscribedToLoader.prime(user.id, authorList);
                transformed.userSubscribedTo = authorList;
              }

              if (needsSubscribedToUser && user.subscribedToUser) {
                const subscriptions = user.subscribedToUser as unknown as Array<{
                  subscriber: Prisma.UserGetPayload<{}>;
                }>;
                const subscriberList = subscriptions.map((sub) => sub.subscriber).filter(Boolean) as unknown[];
                loaders.subscribedToUserLoader.prime(user.id, subscriberList);
                transformed.subscribedToUser = subscriberList;
              }

              return transformed;
            });

            return transformedUsers;
          }

          return users;
        },
      },
      user: {
        type: User,
        args: {
          id: { type: new GraphQLNonNull(UUIDType) },
        },
        resolve: async (_parent, args: { id: string }) => {
          return prisma.user.findUnique({
            where: { id: args.id },
          });
        },
      },
      posts: {
        type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(Post))),
        resolve: async () => {
          return prisma.post.findMany();
        },
      },
      post: {
        type: Post,
        args: {
          id: { type: new GraphQLNonNull(UUIDType) },
        },
        resolve: async (_parent, args: { id: string }) => {
          return prisma.post.findUnique({
            where: { id: args.id },
          });
        },
      },
      profiles: {
        type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(Profile))),
        resolve: async () => {
          return prisma.profile.findMany({
            include: {
              memberType: true,
            },
          });
        },
      },
      profile: {
        type: Profile,
        args: {
          id: { type: new GraphQLNonNull(UUIDType) },
        },
        resolve: async (_parent, args: { id: string }) => {
          return prisma.profile.findUnique({
            where: { id: args.id },
            include: {
              memberType: true,
            },
          });
        },
      },
    },
  });

  const Mutations = new GraphQLObjectType({
    name: 'Mutations',
    fields: {
      createUser: {
        type: new GraphQLNonNull(User),
        args: {
          dto: { type: new GraphQLNonNull(CreateUserInput) },
        },
        resolve: async (_parent, args: { dto: { name: string; balance: number } }) => {
          return prisma.user.create({
            data: args.dto,
          });
        },
      },
      createProfile: {
        type: new GraphQLNonNull(Profile),
        args: {
          dto: { type: new GraphQLNonNull(CreateProfileInput) },
        },
        resolve: async (
          _parent,
          args: { dto: { isMale: boolean; yearOfBirth: number; userId: string; memberTypeId: string } },
        ) => {
          return prisma.profile.create({
            data: {
              isMale: args.dto.isMale,
              yearOfBirth: args.dto.yearOfBirth,
              userId: args.dto.userId,
              memberTypeId: args.dto.memberTypeId,
            },
            include: {
              memberType: true,
            },
          });
        },
      },
      createPost: {
        type: new GraphQLNonNull(Post),
        args: {
          dto: { type: new GraphQLNonNull(CreatePostInput) },
        },
        resolve: async (
          _parent,
          args: { dto: { title: string; content: string; authorId: string } },
        ) => {
          return prisma.post.create({
            data: args.dto,
          });
        },
      },
      changePost: {
        type: new GraphQLNonNull(Post),
        args: {
          id: { type: new GraphQLNonNull(UUIDType) },
          dto: { type: new GraphQLNonNull(ChangePostInput) },
        },
        resolve: async (
          _parent,
          args: { id: string; dto: { title?: string; content?: string } },
        ) => {
          return prisma.post.update({
            where: { id: args.id },
            data: args.dto,
          });
        },
      },
      changeProfile: {
        type: new GraphQLNonNull(Profile),
        args: {
          id: { type: new GraphQLNonNull(UUIDType) },
          dto: { type: new GraphQLNonNull(ChangeProfileInput) },
        },
        resolve: async (
          _parent,
          args: { id: string; dto: { isMale?: boolean; yearOfBirth?: number; memberTypeId?: string } },
        ) => {
          return prisma.profile.update({
            where: { id: args.id },
            data: args.dto,
            include: {
              memberType: true,
            },
          });
        },
      },
      changeUser: {
        type: new GraphQLNonNull(User),
        args: {
          id: { type: new GraphQLNonNull(UUIDType) },
          dto: { type: new GraphQLNonNull(ChangeUserInput) },
        },
        resolve: async (
          _parent,
          args: { id: string; dto: { name?: string; balance?: number } },
        ) => {
          return prisma.user.update({
            where: { id: args.id },
            data: args.dto,
          });
        },
      },
      deleteUser: {
        type: new GraphQLNonNull(GraphQLString),
        args: {
          id: { type: new GraphQLNonNull(UUIDType) },
        },
        resolve: async (_parent, args: { id: string }) => {
          await prisma.user.delete({
            where: { id: args.id },
          });
          return args.id;
        },
      },
      deletePost: {
        type: new GraphQLNonNull(GraphQLString),
        args: {
          id: { type: new GraphQLNonNull(UUIDType) },
        },
        resolve: async (_parent, args: { id: string }) => {
          await prisma.post.delete({
            where: { id: args.id },
          });
          return args.id;
        },
      },
      deleteProfile: {
        type: new GraphQLNonNull(GraphQLString),
        args: {
          id: { type: new GraphQLNonNull(UUIDType) },
        },
        resolve: async (_parent, args: { id: string }) => {
          await prisma.profile.delete({
            where: { id: args.id },
          });
          return args.id;
        },
      },
      subscribeTo: {
        type: new GraphQLNonNull(GraphQLString),
        args: {
          userId: { type: new GraphQLNonNull(UUIDType) },
          authorId: { type: new GraphQLNonNull(UUIDType) },
        },
        resolve: async (_parent, args: { userId: string; authorId: string }) => {
          await prisma.subscribersOnAuthors.create({
            data: {
              subscriberId: args.userId,
              authorId: args.authorId,
            },
          });
          return args.userId;
        },
      },
      unsubscribeFrom: {
        type: new GraphQLNonNull(GraphQLString),
        args: {
          userId: { type: new GraphQLNonNull(UUIDType) },
          authorId: { type: new GraphQLNonNull(UUIDType) },
        },
        resolve: async (_parent, args: { userId: string; authorId: string }) => {
          await prisma.subscribersOnAuthors.delete({
            where: {
              subscriberId_authorId: {
                subscriberId: args.userId,
                authorId: args.authorId,
              },
            },
          });
          return args.userId;
        },
      },
    },
  });

  return new GraphQLSchema({
    query: RootQueryType,
    mutation: Mutations,
  });
}
