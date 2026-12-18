CREATE TABLE public_article_covers (
  id VARCHAR(36) PRIMARY KEY,
  content_type VARCHAR(32) NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png')),
  data MEDIUMBLOB NOT NULL,
  created_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE public_articles (
  id VARCHAR(36) PRIMARY KEY,
  category VARCHAR(24) NOT NULL CHECK (category IN ('hop-tac', 'dao-tao', 'sinh-vien')),
  title VARCHAR(180) NOT NULL,
  summary VARCHAR(360) NOT NULL,
  content TEXT NOT NULL,
  cover_url VARCHAR(500) NOT NULL,
  photo_credit VARCHAR(240) NOT NULL DEFAULT '',
  featured TINYINT(1) NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  display_order INT NOT NULL DEFAULT 0,
  created_by VARCHAR(36) NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  published_at DATETIME(6) NULL,
  CONSTRAINT fk_public_articles_author FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX ix_public_articles_pub (status, featured, display_order, published_at, id),
  INDEX ix_public_articles_admin (updated_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO public_articles (
  id, category, title, summary, content, cover_url, photo_credit, featured, status, display_order, created_at, updated_at, published_at
) VALUES
(
  '00000000-0000-4000-8000-00000000a001',
  'hop-tac',
  'Đối thoại và kết nối trong đào tạo',
  'Chia sẻ chuyên môn và lắng nghe nhu cầu của sinh viên là nền tảng cho hợp tác hiệu quả.',
  'Để một thỏa thuận đi vào thực tiễn, hai bên cần thống nhất mục tiêu, đầu mối phụ trách và phạm vi công việc.\n\nCó thể bắt đầu từ những hoạt động nhỏ như chia sẻ chuyên môn, dự án học tập hoặc hướng nghiệp. Việc đánh giá kết quả định kỳ giúp điều chỉnh kế hoạch phù hợp.',
  '/partner-network/image-10.webp',
  'Ảnh minh họa: Tiền Phong (theo dấu nguồn trên ảnh). Nội dung tham khảo, không phải thông báo chính thức.',
  1,
  'PUBLISHED',
  1,
  UTC_TIMESTAMP(6),
  UTC_TIMESTAMP(6),
  UTC_TIMESTAMP(6)
),
(
  '00000000-0000-4000-8000-00000000a002',
  'dao-tao',
  'Gắn kiến thức với nhu cầu nghề nghiệp',
  'Đưa trải nghiệm thực tiễn vào quá trình học tập.',
  'Nhà trường có thể phối hợp với doanh nghiệp xác định những kỹ năng cần thiết và xây dựng bài tập gắn với tình huống thực tế.\n\nCác buổi trao đổi chuyên môn và dự án thực hành là cơ hội để sinh viên hiểu rõ hơn về môi trường làm việc.',
  '/partner-network/image-11.webp',
  'Ảnh minh họa: UTH (theo nhận diện trên ảnh). Nội dung tham khảo, không phải thông báo chính thức.',
  0,
  'PUBLISHED',
  2,
  UTC_TIMESTAMP(6),
  UTC_TIMESTAMP(6),
  UTC_TIMESTAMP(6)
),
(
  '00000000-0000-4000-8000-00000000a003',
  'sinh-vien',
  'Chuẩn bị cho kỳ thực tập',
  'Chủ động xây dựng kỹ năng và tìm hiểu môi trường làm việc.',
  'Sinh viên nên tìm hiểu yêu cầu vị trí, chuẩn bị hồ sơ và xác định mục tiêu học tập trước kỳ thực tập.\n\nTrong quá trình thực tập, hãy trao đổi với người hướng dẫn, ghi nhận phản hồi và tổng kết những kỹ năng đã phát triển.',
  '/partner-network/image-12.webp',
  'Ảnh minh họa do người dùng cung cấp. Nội dung tham khảo, không phải thông báo chính thức.',
  0,
  'PUBLISHED',
  3,
  UTC_TIMESTAMP(6),
  UTC_TIMESTAMP(6),
  UTC_TIMESTAMP(6)
);
