const path = require("path");
const User = require("../models/User");
const { getIo } = require("../socketSetup");

// Get all users (for contact list, excluding self)
exports.getAllUsers = async (req, res) => {
  try {
    // To make search more flexible, you can accept a query parameter
    const keyword = req.query.search
      ? {
          $or: [
            // Search by username OR email
            { username: { $regex: req.query.search, $options: "i" } },
            { email: { $regex: req.query.search, $options: "i" } },
            { firstName: { $regex: req.query.search, $options: "i" } },
            { lastName: { $regex: req.query.search, $options: "i" } },
          ],
        }
      : {};

    // Exclude the current user from search results
    const users = await User.find({
      ...keyword,
      _id: { $ne: req.user._id },
    }).select("-password");
    res.json(users);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error fetching users" });
  }
};

exports.updateUserProfile = async (req, res) => {
  const user = await User.findById(req.user._id);

  if (user) {
    if (req.body.username && req.body.username !== user.username) {
      const usernameExists = await User.findOne({
        username: req.body.username,
      });
      if (usernameExists) {
        return res.status(400).json({ message: "Username already taken." });
      }
      user.username = req.body.username;
    }

    // Check for email uniqueness - only if email is being changed
    if (req.body.email && req.body.email !== user.email) {
      const emailExists = await User.findOne({ email: req.body.email });
      if (emailExists) {
        return res
          .status(400)
          .json({ message: "Email address already registered." });
      }
      user.email = req.body.email;
    }

    if (req.body.firstName !== undefined) user.firstName = req.body.firstName;
    if (req.body.lastName !== undefined) user.lastName = req.body.lastName;
    if (req.body.gender !== undefined) user.gender = req.body.gender;

    if (req.file) {
      if (user.avatar && user.avatar !== "/uploads/default.jpg") {
        const oldAvatarPath = path.join(__dirname, "..", user.avatar);
        try {
          if (oldAvatarPath.includes(path.join(__dirname, "..", "uploads"))) {
            fs.unlink(oldAvatarPath, (err) => {
              if (err) console.error("Error deleting old avatar:", err);
            });
          } else {
            console.warn(
              "Attempt to delete file outside upload directory prevented."
            );
          }
        } catch (unlinkErr) {
          console.error("Error deleting old avatar file:", unlinkErr);
        }
        user.avatar = `/uploads/avatars/${req.file.filename}`;
      } else {
        user.avatar = `/uploads/avatars/${req.file.filename}`;
      }
    }

    if (req.body.password) {
      user.password = req.body.password; // pre("save") middleware will hash this
    }

    const updatedUser = await user.save(); // Save the changes
    res.json({
      // Send the updated user data back
      _id: updatedUser._id,
      firstName: updatedUser.firstName,
      lastName: updatedUser.lastName,
      username: updatedUser.username,
      email: updatedUser.email,
      avatar: updatedUser.avatar,
      gender: updatedUser.gender,
      // token: generateToken(updatedUser._id), // Do NOT generate new token unless really needed (e.g. after password change)
    });
  } else {
    res.status(404).json({ message: "User not found" });
  }
};

exports.blockUser = async (req, res) => {
  const { userIdToBlock } = req.body;
  const userId = req.user._id;

  try {
    if (userId.toString() === userIdToBlock) {
      return res.status(400).json({ message: "Cannot block yourself" });
    }

    const user = await User.findById(userId);
    if (!user.blockedUsers.includes(userIdToBlock)) {
      user.blockedUsers.push(userIdToBlock);
      await user.save();
    }

    const io = getIo();
    io.to(userIdToBlock).emit("blockedByUser", { blockedBy: userId });

    res.status(200).json({ message: "User blocked successfully" });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.unblockUser = async (req, res) => {
  const { userIdToUnblock } = req.body;
  const userId = req.user._id;

  try {
    const user = await User.findById(userId);
    user.blockedUsers = user.blockedUsers.filter(
      (id) => id.toString() !== userIdToUnblock
    );
    await user.save();

    const io = getIo();
    io.to(userIdToUnblock).emit("unblockedByUser", { unblockedBy: userId });

    res.status(200).json({ message: "User unblocked successfully" });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const userId = req.user._id;
    const { text, emoji } = req.body;

    const user = await User.findByIdAndUpdate(
      userId,
      {
        status: { text, emoji, updatedAt: new Date() },
        lastSeen: new Date(),
      },
      { new: true },
    ).select("-password");

    const io = getIo();
    io.emit("userStatusUpdated", { userId, status: user.status });

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
