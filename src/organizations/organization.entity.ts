import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, OneToMany } from 'typeorm';

@Entity('organizations')
export class Organization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  /** URL-safe identifier, e.g. "acme-corp" */
  @Column({ unique: true })
  slug: string;

  @CreateDateColumn()
  createdAt: Date;
}
